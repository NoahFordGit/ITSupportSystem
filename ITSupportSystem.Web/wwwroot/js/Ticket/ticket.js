import { TicketRepository } from "./TicketRepository.js";

// The API's address comes from appsettings.json ("API:BaseUrl"), through the
// controller and the view's data-api-base attribute.
const app = document.querySelector("#ticketApp");
const TOKEN = app.dataset.apiToken;
const repo = new TicketRepository(app.dataset.apiBase, TOKEN);

// Role logic
const CAN_SEE_ALL  = app.dataset.canSeeAll === "true";
const CURRENT_USER = app.dataset.currentUserId;

// For HTML dialog boxes
const tbody = document.querySelector("#ticketTable tbody");

const createDialog = document.querySelector("#createDialog");
const editDialog   = document.querySelector("#editDialog");
const deleteDialog = document.querySelector("#deleteDialog");

const createForm = document.querySelector("#createTicketForm");
const editForm   = document.querySelector("#editTicketForm");
const deleteForm = document.querySelector("#deleteTicketForm");


loadTickets();

async function loadTickets() {
    try {
        const tickets = CAN_SEE_ALL ? await repo.readAll() : await repo.readMine();
        tbody.innerHTML = "";
        tickets.forEach(t => addTicketRow(t));
    } catch (err) {
        showError(err.message);
    }
}

// Helper functions

// function canAccess(ticket) {
//     return CAN_SEE_ALL || ticket.userId === CURRENT_USER;
// } // End function

function pretty(value) {
    return String(value).replace(/([a-z])([A-Z])/g, "$1 $2");
} // End function

function setPriorityPill(cell, priority) {
    cell.innerHTML = "";
    const pill = document.createElement("span");
    pill.className = `pill priority-${String(priority).toLowerCase()}`;
    pill.textContent = pretty(priority);
    cell.appendChild(pill);
} 

function addTicketRow(t) {
    const row = document.createElement("tr");
    row.dataset.id = t.ticketId;
    // SQLite can return a UTC timestamp without its timezone suffix.
    const createdAt = /(?:Z|[+-]\d{2}:\d{2})$/i.test(t.createdAt)
        ? t.createdAt
        : `${t.createdAt}Z`;
    row.innerHTML = `
        <td class="ticket-title"></td>
        <td class="ticket-priority"></td>
        <td class="ticket-status">${escapeHtml(pretty(t.status))}</td>
        <td class="ticket-created">${new Date(createdAt).toLocaleString()}</td>
        <td class="text-end">
            ${(CAN_SEE_ALL || t.userId === CURRENT_USER) ? `<button type="button" class="btn btn-sm btn-outline-secondary edit-btn" data-id="${t.ticketId}">Edit</button>` : ""}
            ${deleteDialog ? `<button type="button" class="btn btn-sm btn-outline-danger delete-btn" data-id="${t.ticketId}">Delete</button>` : ""}
        </td>`;
    // Link the title to the ticket details page.
    const link = document.createElement("a");
    link.href = `${app.dataset.detailsUrl}/${encodeURIComponent(t.ticketId)}`;
    link.textContent = t.title;
    setPriorityPill(row.querySelector(".ticket-priority"), t.priority);
    row.querySelector(".ticket-title").appendChild(link);
    tbody.appendChild(row);
} // End function

function updateTicketRow(id, values) {
    const row = tbody.querySelector(`tr[data-id="${CSS.escape(String(id))}"]`);
    if (!row) return;
    // Update the title text inside the existing link.
    row.querySelector(".ticket-title a").textContent = values.Title;
    setPriorityPill(row.querySelector(".ticket-priority"), values.Priority);
    if (values.Status) row.querySelector(".ticket-status").textContent = pretty(values.Status);
} // End function


function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
} // End function


function showError(message) {
    const alert = document.querySelector("dialog[open] .dialog-error")
        ?? document.querySelector("#errorAlert");
    alert.textContent = message;
    alert.classList.remove("d-none");
} // End function


// Dialog plumbing

document.querySelectorAll("dialog").forEach(dialog => {
    dialog.querySelectorAll(".close-btn").forEach(button =>
        button.addEventListener("click", () => dialog.close()));

    dialog.addEventListener("close", () => {
        dialog.querySelector("form")?.reset();
        dialog.querySelector(".dialog-error")?.classList.add("d-none");
    });
});

document.querySelector("#openCreateBtn").addEventListener("click", () => {
    createDialog.showModal();
});

// Create: POST api/tickets
createForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(createForm);
    try {
        const t = await repo.create({
            title: fd.get("Title"),
            description: fd.get("Description") ?? "",
            priority: fd.get("Priority")
        });
        addTicketRow(t);
        createDialog.close();
    } catch (err) {
        showError(err.message);
    } // End try/catch
});

// Edit part one: GET api/tickets/{id}
document.querySelector("#ticketTable").addEventListener("click", async (e) => {
    const button = e.target.closest(".edit-btn");
    if (!button) return;

    try {
        const t = await repo.read(button.dataset.id); // also re-checks access (403 -> error)
        editForm.elements["Id"].value = t.ticketId;
        editForm.elements["Title"].value = t.title;
        editForm.elements["Description"].value = t.description;
        editForm.elements["Priority"].value = t.priority;
        if (editForm.elements["Status"]) {
            editForm.elements["Status"].value = t.status;
            editForm.elements["OriginalStatus"].value = t.status;
        } // End if
        editDialog.showModal();
    } catch (err) {
        showError(err.message);
    } // End try/catch
});

// Edit part two: PUT api/tickets/{id}
editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const formData = new FormData(editForm);
    const id = formData.get("Id");
    const payload = {
        title: formData.get("Title"),
        description: formData.get("Description"),
        priority: formData.get("Priority")
    };

    try {
        await repo.update(id, payload);

        if (editForm.elements["Status"]) {
            const original = formData.get("OriginalStatus");
            const newStatus = formData.get("Status");
            if (newStatus !== original) {
                await repo.updateStatus(id, newStatus);
            } // End if
        } // End if

        updateTicketRow(id, Object.fromEntries(formData));
        editDialog.close();
    } catch (err) {
        showError(err.message);
    } // End try/catch
});

// Delete part one
document.querySelector("#ticketTable").addEventListener("click", (e) => {
    const button = e.target.closest(".delete-btn");
    if (!button || !deleteDialog) return;

    const row = button.closest("tr");
    deleteForm.elements["Id"].value = button.dataset.id;
    document.querySelector("#deleteTicketId").textContent = button.dataset.id;
    document.querySelector("#deleteTicketName").textContent =
        row.querySelector(".ticket-title").textContent;
    deleteDialog.showModal();
});

// Delete part two: DELETE api/tickets/{id}
deleteForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = deleteForm.elements["Id"].value;

    try {
        await repo.delete(id);
        tbody.querySelector(`tr[data-id="${CSS.escape(id)}"]`)?.remove();
        deleteDialog.close();
    } catch (err) {
        showError(err.message);
    } // End try/catch
});
