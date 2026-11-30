import { UserRepository } from "./UserRepository.js";

const app = document.querySelector("#users");
const repo = new UserRepository(app.dataset.apiBase, app.dataset.apiToken);
const CURRENT_USER = app.dataset.currentUserId;

const table = document.querySelector("#users-table");
const tbody = table.querySelector("tbody");
const countEl = document.querySelector("#userCount");

const editDialog = document.querySelector("#editDialog");
const deleteDialog = document.querySelector("#deleteDialog");
const editForm = document.querySelector("#editUserForm");
const deleteForm = document.querySelector("#deleteUserForm");

loadUsers();

async function loadUsers() {
    try {
        const users = await repo.readAll();
        tbody.innerHTML = "";

        if (users.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">No users found.</td></tr>`;
        }

        users.forEach(u => addUserRow(u));
        countEl.textContent = users.length;
    } catch (err) {
        tbody.innerHTML = "";
        showError(err.message.startsWith("HTTP 401")
            ? "Your session has expired. Please log in again."
            : err.message);
    }
}

function addUserRow(u) {
    const row = document.createElement("tr");
    row.dataset.id = u.id;
    row.dataset.name = `${u.firstName} ${u.lastName}`;
    row.innerHTML = `
        <td>${escapeHtml(u.firstName)} ${escapeHtml(u.lastName)}</td>
        <td>${escapeHtml(u.email)}</td>
        <td><span class="role-pill role-${escapeHtml(u.role.toLowerCase())}">${escapeHtml(u.role)}</span></td>
        <td>${new Date(u.dateCreated).toLocaleDateString()}</td>
        <td class="text-end">
            <button type="button" class="btn btn-sm btn-outline-secondary edit-btn" data-id="${escapeHtml(u.id)}">Edit</button>
            ${u.id !== CURRENT_USER
                ? `<button type="button" class="btn btn-sm btn-outline-danger delete-btn" data-id="${escapeHtml(u.id)}">Delete</button>`
                : ""}
        </td>`;
    tbody.appendChild(row);
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
}

// Shows the error inside the open dialog if there is one, otherwise above the table.
function showError(message) {
    const alert = document.querySelector("dialog[open] .dialog-error")
        ?? document.querySelector("#errorAlert");
    alert.textContent = message;
    alert.classList.remove("d-none");
}


// Dialog plumbing: Cancel closes, and closing resets the form and hides its error.
document.querySelectorAll("dialog").forEach(dialog => {
    dialog.querySelectorAll(".close-btn").forEach(button =>
        button.addEventListener("click", () => dialog.close()));

    dialog.addEventListener("close", () => {
        dialog.querySelector("form")?.reset();
        dialog.querySelector(".dialog-error")?.classList.add("d-none");
    });
});


// One listener on the table handles the buttons in every row (event delegation).
table.addEventListener("click", async (e) => {
    const editBtn = e.target.closest(".edit-btn");
    const deleteBtn = e.target.closest(".delete-btn");

    // Edit part one: GET api/users/{id} to fill the form with fresh data
    if (editBtn) {
        try {
            const u = await repo.read(editBtn.dataset.id);
            editForm.elements["Id"].value = u.id;
            editForm.elements["UserName"].value = u.userName;
            editForm.elements["FirstName"].value = u.firstName;
            editForm.elements["LastName"].value = u.lastName;
            editForm.elements["Email"].value = u.email;
            editForm.elements["PhoneNumber"].value = u.phoneNumber ?? "";
            editForm.elements["Role"].value = u.role;
            editForm.elements["OriginalRole"].value = u.role;
            editDialog.showModal();
        } catch (err) {
            showError(err.message);
        }
    }

    // Delete part one: confirm with the user's name
    if (deleteBtn) {
        deleteForm.elements["Id"].value = deleteBtn.dataset.id;
        document.querySelector("#deleteUserName").textContent =
            deleteBtn.closest("tr").dataset.name;
        deleteDialog.showModal();
    }
});

// Edit part two: PUT api/users/{id}, then PUT api/users/{id}/role only if the role changed
editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(editForm);
    const id = fd.get("Id");

    try {
        await repo.update(id, {
            userName: fd.get("UserName"),
            email: fd.get("Email"),
            firstName: fd.get("FirstName"),
            lastName: fd.get("LastName"),
            phoneNumber: fd.get("PhoneNumber") || null   // an empty string would fail [Phone]
        });

        if (fd.get("Role") !== fd.get("OriginalRole")) {
            await repo.changeRole(id, fd.get("Role"));
        }

        editDialog.close();
        await loadUsers();
    } catch (err) {
        showError(err.message);
    }
});

// Delete part two: DELETE api/users/{id}
deleteForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = deleteForm.elements["Id"].value;

    try {
        await repo.delete(id);
        deleteDialog.close();
        await loadUsers();
    } catch (err) {
        showError(err.message);   // e.g. "Cannot remove the last Admin."
    }
});
