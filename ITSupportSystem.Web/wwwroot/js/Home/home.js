import { TicketRepository } from "../Ticket/TicketRepository.js";
import { isActive, isAssignedTo, isOverdue, ticketCreatedTimestamp } from "../Ticket/ticketQueue.js";

// The role comes from the Razor view. The API still checks access for every request.
const home = document.querySelector("#home");
const { apiBase, apiToken, currentUserId, detailsUrl, role } = home.dataset;
const repo = new TicketRepository(apiBase, apiToken);
const ticketList = document.querySelector("#homeTickets");
const queueMessage = document.querySelector("#homeQueueMessage");
const ticketCount = document.querySelector("#homeTicketCount");
const priorityOrder = ["Low", "Medium", "High", "Critical"];

loadTickets();

// Render three tickets and count all tickets that match the right-hand card.
async function loadTickets() {
    try {
        const tickets = role === "User" ? await repo.readMine() : await repo.readAll();
        const latestFirst = (a, b) => ticketCreatedTimestamp(b) - ticketCreatedTimestamp(a)
            || b.ticketId - a.ticketId;
        let preview;

        if (role === "Staff") {
            preview = tickets.filter(ticket => isActive(ticket) && !ticket.assignedToUserId)
                .sort((a, b) => priorityOrder.indexOf(b.priority) - priorityOrder.indexOf(a.priority)
                    || latestFirst(a, b));
            ticketCount.textContent = tickets.filter(ticket => isAssignedTo(ticket, currentUserId)).length;
        } else {
            preview = tickets.sort(latestFirst);
            if (role === "Admin") {
                const now = Date.now();
                ticketCount.textContent = tickets.filter(ticket => isOverdue(ticket, now)).length;
            }
        } // End if

        ticketList.replaceChildren(...preview.slice(0, 3).map(ticketRow));
        ticketList.hidden = preview.length === 0;
        queueMessage.classList.remove("text-danger");
        queueMessage.textContent = preview.length > 0 ? ""
            : role === "Staff" ? "No tickets are available to claim."
            : role === "User" ? "You haven’t submitted any tickets yet."
            : "No tickets have been submitted yet.";
        queueMessage.hidden = preview.length > 0;
        return true;
    } catch {
        ticketList.hidden = true;
        if (ticketCount) ticketCount.textContent = "—";
        showQueueError("Couldn’t load tickets. Refresh the page to try again.");
        return false;
    } // End try/catch
} // End function

function ticketRow(ticket) {
    const row = document.createElement("li");
    row.className = "home-ticket-row";

    // Use textContent for ticket titles because users can enter them.
    const link = document.createElement("a");
    link.className = "home-ticket-link";
    link.href = `${detailsUrl}/${encodeURIComponent(ticket.ticketId)}`;
    const title = document.createElement("span");
    title.className = "home-ticket-title";
    title.textContent = ticket.title;
    title.title = ticket.title;

    const badge = document.createElement("span");
    if (role === "Staff") {
        badge.className = `pill priority-${ticket.priority.toLowerCase()}`;
        badge.textContent = ticket.priority;
        link.append(title);

        const claimButton = document.createElement("button");
        claimButton.className = "btn btn-sm btn-outline-secondary home-claim-btn";
        claimButton.type = "button";
        claimButton.textContent = "Claim";
        claimButton.setAttribute("aria-label", `Claim ticket #${ticket.ticketId}: ${ticket.title}`);
        claimButton.addEventListener("click", () => claimTicket(ticket.ticketId, claimButton));
        row.append(badge, link, claimButton);
    } else {
        const id = document.createElement("span");
        id.className = "home-ticket-id";
        id.textContent = `#${ticket.ticketId}`;
        link.append(id, title);

        // Highlight unassigned tickets that are still waiting for work to start.
        const status = role === "Admin" && !ticket.assignedToUserId
            && (ticket.status === "New" || ticket.status === "Open") ? "Unassigned" : ticket.status;
        badge.className = `pill home-ticket-status status-${status.toLowerCase()}`;
        badge.textContent = status === "InProgress" ? "In progress" : status;
        row.append(link, badge);
    } // End if
    return row;
} // End function

// Refresh both cards after a claim, including when another staff member got it first.
async function claimTicket(id, button) {
    const buttons = ticketList.querySelectorAll(".home-claim-btn");
    const hadFocus = document.activeElement === button;
    buttons.forEach(item => { item.disabled = true; });
    queueMessage.hidden = true;
    try {
        await repo.claim(id);
        await loadTickets();
    } catch (error) {
        if (error.status === 409 || error.status === 404) {
            if (await loadTickets()) showQueueError("That ticket is no longer available to claim.");
        } else {
            showQueueError("Couldn’t claim the ticket. Try again.");
        } // End if
    } finally {
        buttons.forEach(item => { item.disabled = false; });
        if (hadFocus && document.activeElement === document.body) {
            const next = ticketList.hidden ? null : button.isConnected ? button
                : ticketList.querySelector(".home-claim-btn:not(:disabled)");
            (next ?? document.querySelector("#homeQueueTitle")).focus();
        }
    } // End try/catch
} // End function

function showQueueError(message) {
    queueMessage.textContent = message;
    queueMessage.classList.add("text-danger");
    queueMessage.hidden = false;
} // End function
