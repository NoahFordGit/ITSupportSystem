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
    document.querySelector("#ticketTitle").textContent = ticket.title;
    document.querySelector("#ticketDescription").textContent = ticket.description || "No description provided.";
    document.querySelector("#ticketPriority").textContent = ticket.priority;
    document.querySelector("#ticketStatus").textContent = ticket.status === "InProgress" ? "In Progress" : ticket.status;
    document.querySelector("#ticketCreated").textContent = formatDate(ticket.createdAt);
    document.querySelector("#ticketUpdated").textContent = formatDate(ticket.updatedAt);
    // Finishing a ticket closes the add form while leaving its discussion visible.
    comments.setCreationAllowed(!["Resolved", "Closed"].includes(ticket.status));
} // End function

// Keep the entries, editor, and API actions together for a ticket activity section.
function activitySection(section, { resource, label, idKey, dateKey, fields, canEdit }) {
    const entriesList = section.querySelector("[data-entries]");
    const message = section.querySelector("[data-message]");
    const form = section.querySelector("[data-entry-form]");
    const submit = form.querySelector("[type=submit]");
    const cancel = form.querySelector("[data-cancel]");
    const closedNotice = section.querySelector("#commentsClosed");
    let entries = [];
    let editing = null;
    let creationAllowed = true;
    let loaded = false;
    let busy = false;
    let loadVersion = 0;

    // Use the same form to add an entry or edit the selected entry.
    function showEditor(entry = null) {
        editing = entry;
        form.reset();
        if (entry) {
            for (const field of fields) form.elements[field].value = entry[field];
        }
        submit.textContent = entry ? `Save ${label}` : `Add ${label}`;
        cancel.hidden = !entry;
        updateEditorVisibility();
        if (entry) form.elements[fields[0]].focus();
    } // End function

    // Keep the editor available for an existing entry when new entries are closed.
    function updateEditorVisibility() {
        form.hidden = !loaded || (!editing && !creationAllowed);
        if (closedNotice) closedNotice.hidden = creationAllowed;
    } // End function

    // Ignore additional row actions while an entry is being saved or deleted.
    function addButton(container, text, style, action) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `btn btn-sm btn-outline-${style} me-2`;
        button.textContent = text;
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
            const meta = document.createElement("p");
            meta.className = "small text-body-secondary mb-1";
            const author = entry.authorName || (entry.userId === currentUserId ? "You" : "Unknown author");
            meta.textContent = `${author} · ${formatDate(entry[dateKey])}`;
            item.append(meta);

            // Render submitted text as plain text and keep its line breaks.
            for (const field of fields) {
                const text = document.createElement(field === "logAction" ? "strong" : "p");
                text.className = "text-break mb-2";
                text.style.whiteSpace = "pre-wrap";
                text.textContent = entry[field];
                item.append(text);
            }
            if (canEdit(entry)) addButton(item, "Edit", "secondary", () => showEditor(entry));
            if (canDelete) addButton(item, "Delete", "danger", () => deleteEntry(entry));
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

    // Run the write and refresh the list. An API error leaves the editor input in place.
    async function mutate(action, feedback, resetEditor = true) {
        busy = true;
        submit.disabled = cancel.disabled = true;
        try {
            await action();
            if (resetEditor) showEditor();
            await refresh(feedback);
        } catch (error) {
            showError(message, error);
        } finally {
            busy = false;
            submit.disabled = cancel.disabled = false;
        }
    } // End function

    // Confirm deletion and keep a draft if it belongs to a different entry.
    function deleteEntry(entry) {
        if (!window.confirm(`Delete this ${label}?`)) return;
        mutate(() => repository.deleteActivity(resource, entry[idKey]), `Deleted ${label}.`, editing?.[idKey] === entry[idKey]);
    } // End function

    // Cancel returns to add mode. Submit chooses between creating and editing an entry.
    cancel.addEventListener("click", () => showEditor());
    form.addEventListener("submit", event => {
        event.preventDefault();
        if (busy || (!editing && !creationAllowed)) return;
        const values = formValues(form);
        const id = editing?.[idKey];
        if (id) {
            mutate(() => repository.updateActivity(resource, id, values), `Saved ${label}.`);
        } else {
            mutate(() => repository.createActivity(resource, { ...values, ticketId: Number(ticketId) }), `Added ${label}.`);
        }
    }); // End submit handler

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
        for (const field of ["title", "description", "priority"]) {
            ticketForm.elements[field].value = ticket[field];
        }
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
function bindTicketSave(form, save, success, afterSave) {
    form.addEventListener("submit", async event => {
        event.preventDefault();
        const values = formValues(form);
        ticketSaveButtons.forEach(button => { button.disabled = true; });
        showMessage(ticketMessage, "");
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
                showMessage(ticketMessage, `${success} Reload the page to refresh the ticket.`, true);
            }
        } catch (error) {
            showError(ticketMessage, error);
        } finally {
            ticketSaveButtons.forEach(button => { button.disabled = false; });
        }
    }); // End submit handler
} // End function

// Save ticket fields and status through their separate endpoints.
bindTicketSave(ticketForm, values => repository.update(ticketId, values), "Ticket saved.");
if (statusForm) {
    bindTicketSave(statusForm, values => repository.updateStatus(ticketId, values.status), "Status saved.",
        values => {
            // Update the add-comment form as soon as the status save succeeds.
            comments.setCreationAllowed(!["Resolved", "Closed"].includes(values.status));
            // Reload the history entry recorded by the status endpoint.
            logs?.refresh();
        });
}

loadTicket();
