import { TicketRepository } from "./TicketRepository.js";

// Read the ticket ID, caller information, and API settings from the Razor view.
const page = document.querySelector("#ticketDetails");
const { ticketId, currentUserId, loginUrl } = page.dataset;
const repository = new TicketRepository(page.dataset.apiBase, page.dataset.apiToken);
const canDelete = page.dataset.canDelete === "true";

// Ticket edit and status forms. The status form is only rendered for Staff and Admin.
const ticketForm = document.querySelector("#ticketEditForm");
const statusForm = document.querySelector("#ticketStatusForm");
const ticketMessage = document.querySelector("#ticketSaveMessage");

// Edit ticket dialog. It is filled from the latest ticket each time it opens.
const editDialog = document.querySelector("#editDialog");
const editError = editDialog.querySelector(".dialog-error");
let currentTicket = null;

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

// Format stored UTC dates in the browser's local timezone.
function formatDate(value) {
    if (!value) return "—";
    // SQLite returns stored UTC timestamps without a timezone suffix.
    const timestamp = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`;
    return dateFormat.format(new Date(timestamp));
} // End function

// Show feedback next to the affected ticket or comment form.
function showMessage(element, message, error = false) {
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle("text-danger", error);
} // End function

// Translate common API errors into messages the user can act on.
function showError(element, error) {
    if (error.status === 401) {
        showMessage(element, "Your session has expired.", true);
        const link = document.createElement("a");
        link.href = loginUrl;
        link.textContent = "Log in again";
        element.append(" ", link);
        return;
    }

    if (error.status === 403) {
        showMessage(element, "You don’t have permission to access this ticket or perform this action.", true);
        return;
    }

    if (error.status === 404) {
        showMessage(element, "This ticket or entry could not be found.", true);
        return;
    }

    // Show the API's validation or closed-ticket message when available.
    if (error.status === 400 || error.status === 409) {
        let message = error.detail;
        try {
            const problem = JSON.parse(error.detail);
            message = Object.values(problem.errors ?? {}).flat().join(" ") || problem.detail || problem.title;
        } catch {
            // The API also returns plain-text validation errors.
        }
        showMessage(element, message || "Check the fields and try again.", true);
        return;
    }

    showMessage(element, "The request could not be completed. Please try again.", true);
} // End function

// Build the JSON payload from the form's named inputs.
function formValues(form) {
    return Object.fromEntries(Array.from(new FormData(form), ([name, value]) => [name, value.trim()]));
} // End function

// Fill in the overview with the latest values returned by the API.
function showTicket(ticket) {
    currentTicket = ticket;
    document.querySelector("#ticketTitle").textContent = ticket.title;
    document.querySelector("#ticketDescription").textContent = ticket.description || "No description provided.";

    const priorityPill = document.createElement("span");
    priorityPill.className = `pill priority-${String(ticket.priority).toLowerCase()}`;
    priorityPill.textContent = ticket.priority;
    
    document.querySelector("#ticketPriority").replaceChildren(priorityPill);
    document.querySelector("#ticketStatus").textContent = ticket.status === "InProgress" ? "In Progress" : ticket.status;
    document.querySelector("#ticketCreated").textContent = formatDate(ticket.createdAt);
    document.querySelector("#ticketUpdated").textContent = formatDate(ticket.updatedAt);
    // Finishing a ticket closes the add form while leaving its discussion visible.
    comments.setCreationAllowed(!["Resolved", "Closed"].includes(ticket.status));
} // End function

// Pencil and trash icons for the comment and log entry buttons (fixed markup, no user data).
const ICON_SVG = paths => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const ICONS = {
    edit: ICON_SVG(`<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>`),
    delete: ICON_SVG(`<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>`)
};

// Keep the entries, editor, and API actions together for a ticket activity section.
function activitySection(section, { resource, label, idKey, dateKey, fields, canEdit }) {
    const entriesList = section.querySelector("[data-entries]");
    const message = section.querySelector("[data-message]");
    // The inline form only adds entries. Edit and Delete use the section's dialogs.
    const form = section.querySelector("[data-entry-form]");
    const editDialog = section.querySelector("[data-edit-dialog]");
    const editForm = section.querySelector("[data-edit-form]");
    const editError = editDialog.querySelector(".dialog-error");
    const deleteDialog = section.querySelector("[data-delete-dialog]");
    const deleteForm = section.querySelector("[data-delete-form]");
    const deleteError = deleteDialog.querySelector(".dialog-error");
    const submitButtons = section.querySelectorAll("[type=submit]");
    const closedNotice = section.querySelector("#commentsClosed");
    let entries = [];
    let editing = null;     // entry open in the edit dialog
    let deleting = null;    // entry open in the delete dialog
    let creationAllowed = true;
    let loaded = false;
    let busy = false;
    let loadVersion = 0;

    // Hide the add form until the list loads, and while new entries are closed.
    function updateEditorVisibility() {
        form.hidden = !loaded || !creationAllowed;
        if (closedNotice) closedNotice.hidden = creationAllowed;
    } // End function

    // Open the edit dialog filled with the entry's current values.
    function openEdit(entry) {
        editing = entry;
        for (const field of fields) editForm.elements[field].value = entry[field];
        showMessage(editError, "");
        editDialog.showModal();
    } // End function

    // Open the delete dialog with a preview of the entry.
    function openDelete(entry) {
        deleting = entry;
        deleteDialog.querySelector("[data-delete-preview]").textContent = entry[fields[0]];
        showMessage(deleteError, "");
        deleteDialog.showModal();
    } // End function

    // Small icon button for an entry. The label is read by screen readers and shown on hover.
    // Ignore additional row actions while an entry is being saved or deleted.
    function addButton(container, text, style, action) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `entry-action entry-action-${style}`;
        button.title = text;
        button.setAttribute("aria-label", text);
        button.innerHTML = ICONS[style];
        button.addEventListener("click", () => {
            if (!busy) action();
        });
        container.append(button);
    } // End function

    // Render the author, timestamp, and actions allowed for each entry.
    function render() {
        entriesList.replaceChildren();
        for (const entry of entries) {
            const item = document.createElement("li");
            item.className = "border-top pt-3 pb-2";
            // Author and date on the left, edit/delete icons on the right of the same line.
            const header = document.createElement("div");
            header.className = "d-flex justify-content-between align-items-center mb-1";
            const meta = document.createElement("p");
            meta.className = "small text-body-secondary mb-0";
            const author = entry.authorName || (entry.userId === currentUserId ? "You" : "Unknown author");
            meta.textContent = `${author} · ${formatDate(entry[dateKey])}`;
            const actions = document.createElement("div");
            actions.className = "d-flex gap-1";
            header.append(meta, actions);
            item.append(header);

            // Render submitted text as plain text and keep its line breaks.
            for (const field of fields) {
                const text = document.createElement(field === "logAction" ? "strong" : "p");
                text.className = "text-break mb-2";
                text.style.whiteSpace = "pre-wrap";
                text.textContent = entry[field];
                item.append(text);
            }
            if (canEdit(entry)) addButton(actions, `Edit ${label}`, "edit", () => openEdit(entry));
            if (canDelete) addButton(actions, `Delete ${label}`, "delete", () => openDelete(entry));
            entriesList.append(item);
        }
    } // End function

    // Let the newest request control the list when refreshes overlap.
    async function refresh(feedback) {
        const version = ++loadVersion;
        try {
            const result = await repository.readActivity(resource, ticketId);
            if (version !== loadVersion) return;
            entries = result;
            loaded = true;
            render();
            updateEditorVisibility();
            showMessage(message, feedback || (entries.length ? "" : `No ${resource} yet.`));
        } catch (error) {
            if (version !== loadVersion) return;
            if (feedback && ![401, 403, 404].includes(error.status)) {
                showMessage(message, `${feedback} Reload the page to refresh the list.`, true);
            } else {
                showError(message, error);
            }
        }
    } // End function

    // Run the write, then refresh the list. On success, onSuccess runs (reset a form or
    // close a dialog); an API error is shown in errorElement and leaves the input in place.
    async function mutate(action, feedback, errorElement, onSuccess) {
        busy = true;
        submitButtons.forEach(button => { button.disabled = true; });
        try {
            await action();
            onSuccess();
            await refresh(feedback);
        } catch (error) {
            showError(errorElement, error);
        } finally {
            busy = false;
            submitButtons.forEach(button => { button.disabled = false; });
        }
    } // End function

    // Add: POST
    form.addEventListener("submit", event => {
        event.preventDefault();
        if (busy || !creationAllowed) return;
        const values = formValues(form);
        mutate(() => repository.createActivity(resource, { ...values, ticketId: Number(ticketId) }),
            "", message, () => form.reset());   // no "Added" message; the new entry shows in the list
    }); // End submit handler

    // Edit: PUT
    editForm.addEventListener("submit", event => {
        event.preventDefault();
        if (busy || !editing) return;
        const values = formValues(editForm);
        mutate(() => repository.updateActivity(resource, editing[idKey], values),
            "", editError, () => editDialog.close());
    }); // End submit handler

    // Delete: DELETE
    deleteForm.addEventListener("submit", event => {
        event.preventDefault();
        if (busy || !deleting) return;
        mutate(() => repository.deleteActivity(resource, deleting[idKey]),
            "", deleteError, () => deleteDialog.close());
    }); // End submit handler

    // Cancel buttons close their dialog.
    for (const dialog of [editDialog, deleteDialog]) {
        dialog.querySelector(".close-btn").addEventListener("click", () => dialog.close());
    }

    // Let the ticket page reload the list or change whether new entries are allowed.
    return {
        refresh,
        setCreationAllowed(allowed) {
            creationAllowed = allowed;
            updateEditorVisibility();
        }
    };
} // End function

// Staff and Admin can edit any comment. A User can edit comments they authored.
const comments = activitySection(document.querySelector("#ticketComments"), {
    resource: "comments",
    label: "comment",
    idKey: "commentId",
    dateKey: "createdOn",
    fields: ["content"],
    canEdit: entry => Boolean(statusForm) || entry.userId === currentUserId
});

// Staff and Admin have a log section and can edit its entries.
const logSection = document.querySelector("#ticketLogs");
const logs = logSection && activitySection(logSection, {
    resource: "logs",
    label: "log",
    idKey: "logId",
    dateKey: "loggedOn",
    fields: ["logAction", "description"],
    canEdit: () => true
});

// Load the ticket first so a failed ticket read leaves the page content hidden.
async function loadTicket() {
    try {
        const ticket = await repository.read(ticketId);
        showTicket(ticket);
        if (statusForm) statusForm.elements.status.value = ticket.status;
        document.querySelector("#ticketContent").hidden = false;
        document.querySelector("#ticketLoading").hidden = true;
        await Promise.all([comments.refresh(), logs?.refresh()]);
    } catch (error) {
        showError(document.querySelector("#ticketError"), error);
    } finally {
        document.querySelector("#ticketLoading").hidden = true;
    }
} // End function

const ticketSaveButtons = page.querySelectorAll("#ticketEditForm button, #ticketStatusForm button");

// Use the same save feedback and overview refresh for both ticket forms.
// errorElement is where a failed save is reported (the edit dialog has its own).
function bindTicketSave(form, save, success, afterSave, errorElement = ticketMessage) {
    form.addEventListener("submit", async event => {
        event.preventDefault();
        const values = formValues(form);
        ticketSaveButtons.forEach(button => { button.disabled = true; });
        showMessage(ticketMessage, "");
        showMessage(errorElement, "");
        try {
            await save(values);
            afterSave?.(values);
            try {
                const updated = await repository.read(ticketId);
                showTicket(updated);
                if (form === statusForm) statusForm.elements.status.value = updated.status;
                showMessage(ticketMessage, success);
            } catch {
                // The write succeeded, but the overview could not be refreshed.
                showMessage(ticketMessage, `${success ? `${success} ` : ""}Reload the page to refresh the ticket.`, true);
            }
        } catch (error) {
            showError(errorElement, error);
        } finally {
            ticketSaveButtons.forEach(button => { button.disabled = false; });
        }
    }); // End submit handler
} // End function

// Open the edit dialog with the ticket's current values.
document.querySelector("#openEditBtn").addEventListener("click", () => {
    if (!currentTicket) return;
    for (const field of ["title", "description", "priority"]) {
        ticketForm.elements[field].value = currentTicket[field];
    }
    showMessage(editError, "");
    editDialog.showModal();
});
editDialog.querySelector(".close-btn").addEventListener("click", () => editDialog.close());

// Save ticket fields and status through their separate endpoints.
// A successful edit closes the dialog; a failed one shows the error inside it.
bindTicketSave(ticketForm, values => repository.update(ticketId, values), "",
    () => editDialog.close(), editError);
if (statusForm) {
    bindTicketSave(statusForm, values => repository.updateStatus(ticketId, values.status), "",   // no "Status saved" message; the Status field updates
        values => {
            // Update the add-comment form as soon as the status save succeeds.
            comments.setCreationAllowed(!["Resolved", "Closed"].includes(values.status));
            // Reload the history entry recorded by the status endpoint.
            logs?.refresh();
        });
}

loadTicket();
