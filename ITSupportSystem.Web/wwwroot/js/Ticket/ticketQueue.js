// An active ticket becomes overdue seven days after it was created.
const OVERDUE_AGE = 7 * 24 * 60 * 60 * 1000;

export function ticketCreatedTimestamp(ticket) {
    // SQLite can return a UTC timestamp without its timezone suffix.
    const value = ticket.createdAt;
    return Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`);
} // End function

export function isActive(ticket) {
    return ticket.status !== "Resolved" && ticket.status !== "Closed";
} // End function

export function isOverdue(ticket, now = Date.now()) {
    return isActive(ticket) && now - ticketCreatedTimestamp(ticket) >= OVERDUE_AGE;
} // End function

export function isAssignedTo(ticket, userId) {
    return isActive(ticket) && ticket.assignedToUserId === userId;
} // End function
