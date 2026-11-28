export class UserRepository{
    #baseAddress;
    #token;

    constructor(baseAddress, token=""){
        this.#baseAddress = baseAddress.replace(/\/+$/, "");;
        this.#token = token;
    }

    async #send(path = "", options = {}) {
        const response = await fetch(`${this.#baseAddress}${path}`, {
            headers: {
                "Content-Type": "application/json",
                ...(this.#token && { "Authorization": `Bearer ${this.#token}` })
            },
            ...options
        });

        if (!response.ok) {
            const detail = await response.text();
            throw new Error(`HTTP ${response.status} ${response.statusText}: ${detail}`);
        }

        if (response.status === 204) return null;
        return response.json();
    }

    readAll() {
        return this.#send("/api/users");
    }

    read(id) {
        return this.#send(`/api/users/${encodeURIComponent(id)}`);
    }

    update(id, user) {
        return this.#send(`/api/users/${encodeURIComponent(id)}`,
            { method: "PUT", body: JSON.stringify(user) });
    }

    changeRole(id, role) {
        return this.#send(`/api/users/${encodeURIComponent(id)}/role`,
            { method: "PUT", body: JSON.stringify({ role }) });
    }

    delete(id) {
        return this.#send(`/api/users/${encodeURIComponent(id)}`, { method: "DELETE" });
    }
}