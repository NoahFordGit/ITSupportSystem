import { TicketRepository } from "./TicketRepository.js";

const page = document.querySelector("#ticketDetails");
const repository = new TicketRepository(page.dataset.apiBase, page.dataset.apiToken);
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const loadErrors = {
    401: "Your session has expired. Log in again to view this ticket",
    403: "You don't have permission to view this ticket.",
    404: "This ticket could not be found"
};

function formatDate(value){
    if (!value) return "-";
    // SQLite can return stored UTC timestamps without a timezone suffix.
    const timestamp = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`;
    return dateFormat.format(new Date(timestamp));
}

function showTicket(ticket){
    document.querySelector("#ticketTitle").textContent = ticket.title;
    document.querySelector("#ticketDescription").textContent = ticket.description || "No description provided.";
    document.querySelector("#ticketPriority").textContent = ticket.priority;
    document.querySelector("#ticketStatus").textContent = ticket.status === "InProgress" ? "In Progress" : ticket.status;
    document.querySelector("#ticketCreated").textContent = formatDate(ticket.createdAt);
    document.querySelector("#ticketUpdated").textContent = formatDate(ticket.updatedAt);
}

async function loadTicket(){
    try{
        const ticket = await repository.read(page.dataset.ticketId);
        showTicket(ticket);
        document.querySelector("#ticketContent").hidden = false;
    } catch (error){
        const message = document.querySelector("#ticketError");
        message.textContent = loadErrors[error.status] ?? "Could not load the ticket. Please try again.";
        message.hidden = false;
    } finally{
        document.querySelector("#ticketLoading").hidden = true;
    }
}

loadTicket();
