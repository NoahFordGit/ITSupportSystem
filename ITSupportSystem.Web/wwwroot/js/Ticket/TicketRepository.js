export class TicketRepository {
    #baseAddress
    #token

    constructor(baseAddress, token = "") {
        this.#baseAddress = baseAddress.replace(/\/+$/, "");
        this.#token = token;
    } // End constructor

    async #send(path = "", options = {}) {
        const response = await fetch(`${this.#baseAddress}${path}`, {
            headers: {
                "Content-Type": "application/json",
                ...(this.#token && { "Authorization": `Bearer ${this.#token}` })
            },
            ...options
        });
        if (!response.ok) {
            // Keep the HTTP status and response body for validation and permission messages.
            const detail = await response.text();
            const error = new Error(`HTTP ${response.status} ${response.statusText}: ${detail}`);
            error.status = response.status;
            error.detail = detail;
            throw error;
        } // End if

        if (response.status === 204) return null;
        return response.json();
    } // End async

    // Read all method 
    readAll() {
        return this.#send("/api/tickets");
    } // End method

    // Read mine method
    readMine() {
        return this.#send("/api/tickets/mine");
    } // End method

    // Read (one) method
    read(id) {
        return this.#send(`/api/tickets/${encodeURIComponent(id)}`);
    } // End method

    // Create method
    create(ticket) {
        return this.#send("/api/tickets", { method: "POST", body: JSON.stringify(ticket) });
    } // End method

    // Update method
    update(id, ticket) {
        return this.#send(`/api/tickets/${encodeURIComponent(id)}`,
                { method: "PUT", body: JSON.stringify(ticket) });
    } // End method

    // Update status method
    updateStatus(id, status) {
        return this.#send(`/api/tickets/${encodeURIComponent(id)}/status`,
                { method: "PUT", body: JSON.stringify({ status }) });
    } // End method

    // Claim an available ticket for the signed-in staff member.
    claim(id) {
        return this.#send(`/api/tickets/${encodeURIComponent(id)}/claim`, { method: "PUT" });
    } // End method

    // Delete method 
    delete(id) {
        return this.#send(`/api/tickets/${encodeURIComponent(id)}`,
                    { method: "DELETE" });
    } // End method

    // Read activity for one ticket.
    readActivity(resource, ticketId) {
        return this.#send(`/api/${resource}/ticket/${encodeURIComponent(ticketId)}`);
    } // End method

    // Create an activity entry for a ticket.
    createActivity(resource, entry) {
        return this.#send(`/api/${resource}`, { method: "POST", body: JSON.stringify(entry) });
    } // End method

    // Update an existing activity entry.
    updateActivity(resource, id, entry) {
        return this.#send(`/api/${resource}/${encodeURIComponent(id)}`,
            { method: "PUT", body: JSON.stringify(entry) });
    } // End method

    // Delete an activity entry by ID.
    deleteActivity(resource, id) {
        return this.#send(`/api/${resource}/${encodeURIComponent(id)}`, { method: "DELETE" });
    } // End method
} // End export
