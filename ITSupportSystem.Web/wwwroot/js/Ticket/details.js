import { TicketRepository } from "./TicketRepository.js";

const page = document.querySelector("#ticketDetails");
const { ticketId, loginUrl } = page.dataset;
const repository = new TicketRepository(page.dataset.apiBase, page.dataset.apiToken);
const ticketForm = document.querySelector("#ticketEditForm");
const statusForm = document.querySelector("#ticketStatusForm");
const ticketMessage = document.querySelector("#ticketSaveMessage");
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function formatDate(value) {
    if (!value) return "—";
    // SQLite returns stored UTC timestamps without a timezone suffix.
    const timestamp = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`;
    return dateFormat.format(new Date(timestamp));
}

function showMessage(element, message, error = false) {
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle("text-danger", error);
}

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

    if (error.status === 400) {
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
}

function formValues(form) {
    return Object.fromEntries(Array.from(new FormData(form), ([name, value]) => [name, value.trim()]));
}

function showTicket(ticket) {
    document.querySelector("#ticketTitle").textContent = ticket.title;
    document.querySelector("#ticketDescription").textContent = ticket.description || "No description provided.";
    document.querySelector("#ticketPriority").textContent = ticket.priority;
    document.querySelector("#ticketStatus").textContent = ticket.status === "InProgress" ? "In Progress" : ticket.status;
    document.querySelector("#ticketCreated").textContent = formatDate(ticket.createdAt);
    document.querySelector("#ticketUpdated").textContent = formatDate(ticket.updatedAt);
}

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
    } catch (error) {
        showError(document.querySelector("#ticketError"), error);
    } finally {
        document.querySelector("#ticketLoading").hidden = true;
    }
}

const ticketSaveButtons = page.querySelectorAll("#ticketEditForm button, #ticketStatusForm button");

function bindTicketSave(form, save, success) {
    form.addEventListener("submit", async event => {
        event.preventDefault();
        const values = formValues(form);
        ticketSaveButtons.forEach(button => { button.disabled = true; });
        showMessage(ticketMessage, "");
        try {
            await save(values);
            try {
                const updated = await repository.read(ticketId);
                showTicket(updated);
                if (form === statusForm) statusForm.elements.status.value = updated.status;
                showMessage(ticketMessage, success);
            } catch {
                showMessage(ticketMessage, `${success} Reload the page to refresh the ticket.`, true);
            }
        } catch (error) {
            showError(ticketMessage, error);
        } finally {
            ticketSaveButtons.forEach(button => { button.disabled = false; });
        }
    });
}

bindTicketSave(ticketForm, values => repository.update(ticketId, values), "Ticket saved.");
if (statusForm) {
    bindTicketSave(statusForm, values => repository.updateStatus(ticketId, values.status), "Status saved.");
}

loadTicket();
