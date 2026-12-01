# Resolve: IT Support System

Resolve is a full-stack IT ticketing system built with ASP.NET Core MVC, a REST Web API, Entity Framework Core, and SQLite. Users submit support tickets and discuss them with IT staff, staff track each ticket through to resolution, and administrators manage accounts and roles.

## Features

### Tickets
* Create, view, edit and delete support tickets
* Ticket priorities: `Low, Medium, High, Critical`
* Ticket statuses: `New, Open, In Progress, Pending, Resolved, Closed`
* Changing a ticket's status automatically writes a log entry, saved in the same database transaction
* Users see only their own tickets, while staff and admins see every ticket

### Comments and Logs
* Comments let users and IT staff talk on a ticket
* Logs keep an internal history of each ticket, visible only to staff and admins
* Every entry shows its author and date
* Users can edit their own comments, and staff can edit any comment

### Accounts and Roles
* Register and log in from one page
* Three roles: **User**, **Staff** and **Admin**
* Admin panel to edit users, change roles and delete accounts
* Roles, an admin account and a test staff account are created automatically on startup

### Interface
* Pages load and save data with AJAX, so creating, editing and deleting never reloads the page
* Create, edit and delete forms open in pop-up dialogs
* Bootstrap with a custom dark theme
* Each page adapts to the logged-in user's role

## Tech Stack

### Frontend
* **ASP.NET Core MVC** - Controllers and Razor views
* **JavaScript (AJAX)** - Calls the API with `fetch` and updates the page in place
* **Bootstrap** - Responsive layout, re-themed through its CSS variables
* **CSS3** - Custom theme (`theme.css`), page styles and login styles

### Backend
* **C# / .NET 10** - Application language and runtime
* **ASP.NET Core Web API** - RESTful JSON endpoints for every entity
* **ASP.NET Core Identity** - Accounts, hashed passwords, roles and bearer tokens
* **Entity Framework Core** - Code-first models and migrations

### Database
* **SQLite** - Relational database stored in `ITSupportSystem.API/Data/AppDb.db`

### Testing and Tools
* **xUnit** - Automated tests for the API and the web app
* **Git / GitHub** - Feature branches, conventional commits and pull requests
* **Trello** - Planning board for features, priorities and requirements

## Architecture

Resolve is split into three projects. The web app never talks to the database directly. All data goes through the API.

```text
┌──────────────────────┐
│       Browser        │
│  Razor pages + AJAX  │
└──────────┬───────────┘
           │
           │ HTTP (pages, cookie login)
           ▼
┌──────────────────────┐        ┌──────────────────────┐
│   ITSupportSystem    │        │   ITSupportSystem    │
│        .Web          │───────►│        .Core         │
│  MVC app, port 5086  │        │ Entities, DTOs,      │
└──────────┬───────────┘        │ interfaces, roles    │
           │                    └──────────▲───────────┘
           │ HTTP / JSON                   │
           │ (bearer token)                │
           ▼                               │
┌──────────────────────┐                   │
│   ITSupportSystem    │───────────────────┘
│        .API          │
│ Web API, port 5174   │
└──────────┬───────────┘
           │
           │ Entity Framework Core
           ▼
┌──────────────────────┐
│        SQLite        │
│       Database       │
└──────────────────────┘
```

| Project | Purpose |
|---|---|
| `ITSupportSystem.Core` | Shared class library: entities, DTOs, repository interfaces and role/policy constants |
| `ITSupportSystem.API` | Web API: controllers, repositories, database context, migrations and the data seeder |
| `ITSupportSystem.Web` | MVC app: controllers, Razor views, JavaScript and CSS |
| `ITSupportSystem.API.Tests` | Tests that run the real API against an in-memory SQLite database |
| `ITSupportSystem.Web.Tests` | Tests that run the web app against a fake API |

## API

The API has **30 endpoints** across **5 controllers**, using GET, POST, PUT and DELETE. Requests and responses use DTOs, so internal fields like password hashes are never sent.

| Controller | Route | Endpoints |
|---|---|---|
| Tickets | `/api/tickets` | 7 |
| Users | `/api/users` | 7 |
| Comments | `/api/comments` | 6 |
| Logs | `/api/log` | 6 |
| Account | `/api/account` | 4 |

## Security

* Passwords are hashed by ASP.NET Core Identity and never stored as plain text
* The API checks a bearer token on every request. The web app stores it in a login cookie that expires after 1 hour
* Two authorization policies, `RequireStaffOrAdmin` and `RequireAdmin`, protect staff and admin endpoints
* Opening another user's ticket returns `403 Forbidden`
* The server sets a new ticket's owner and status, so they can't be faked in the request
* Forms use anti-forgery tokens, and CORS only allows the web app to call the API
* The admin password is kept in user secrets, not in the repository

## Running Locally

### Prerequisites

* [.NET 10 SDK](https://dotnet.microsoft.com/download)
* The EF Core tools, if you want to rebuild the database: `dotnet tool install --global dotnet-ef`

### 1. Set the admin password (one time per machine)

On startup the API creates an **Admin** account so you can log in and manage users.
The username and email are in `ITSupportSystem.API/appsettings.json`. The password is
**not** in the repo. Each person keeps their own copy in .NET
[user secrets](https://learn.microsoft.com/aspnet/core/security/app-secrets), which are
stored outside the project folder and never committed.

From the repository root, run:

```bash
dotnet user-secrets set "SeedAdmin:Password" "YourPasswordHere1!" --project ITSupportSystem.API
```

The password must meet ASP.NET Core Identity's default rules: at least 6 characters,
with an uppercase letter, a lowercase letter, a digit, and a symbol.

To check what you set:

```bash
dotnet user-secrets list --project ITSupportSystem.API
```

If you skip this step, the API stops at startup with the error
`Missing configuration value 'SeedAdmin:Password'`.

> **Already have a database from before this change?** The seeder only creates the admin
> if no user named `admin` exists, so an existing `ITSupportSystem.API/Data/AppDb.db`
> keeps its old admin password. Delete `AppDb.db` and run `dotnet ef database update --project ITSupportSystem.API`
> to start fresh with your new password.

### 2. Run the API

```bash
dotnet run --project ITSupportSystem.API
```

The API will be available at `http://localhost:5174`.

### 3. Run the web app

In a second terminal:

```bash
dotnet run --project ITSupportSystem.Web
```

Open `http://localhost:5086` and log in with the admin account.

### 4. Run the tests

```bash
dotnet test
```

The tests don't need user secrets. They use their own in-memory database and provide
their own admin login (see `ITSupportSystem.API.Tests/Infrastructure/ApiFactory.cs`).

### Outside of development

User secrets only load in the `Development` environment. Anywhere else, set the password
as an environment variable. A double underscore stands in for the `:`.

```bash
SeedAdmin__Password=YourPasswordHere1!
```

## Testing

The solution has two xUnit test projects, with **379 tests**, all passing.

* **API tests (265):** start the real API with an in-memory SQLite database. They cover every controller, check that the wrong role gets a `401` or `403`, and follow one ticket through comments, logs and a status change
* **Web tests (114):** run the MVC app against a fake API, so each test controls exactly what the API returns. They cover login, registration, which pages each role can open, and the form validation rules

## Accessibility

Resolve aims to meet [WCAG 2.1 AA](https://www.w3.org/WAI/WCAG21/quickref/). The principles we followed:

### Perceivable
* **Color contrast:** the dark theme's text and button colors were chosen to pass AA contrast. For example, buttons use `#4F46E5` so white text stays readable
* **Color is never the only signal:** priority and status pills always show their name as text, not just a color
* **Page language:** every page sets `lang="en"` so screen readers use the right pronunciation

### Operable
* **Keyboard focus:** buttons, inputs and actions show a visible focus ring
* **Native dialogs:** pop-ups use the HTML `<dialog>` element, so they keep keyboard focus inside and close with Escape. Delete confirmations put focus on the safe choice (Cancel) when they open
* **Clear navigation:** a consistent top navigation bar, with links shown only to roles that can use them

### Understandable
* **Labels on every field:** each input has a `<label>`, including visually hidden labels for compact controls like the status dropdown
* **Helpful errors:** validation messages appear next to the field, and the email you typed is kept after a failed login
* **Autocomplete hints:** login and registration fields use `autocomplete` so browsers and password managers can fill them

### Robust
* **Semantic structure:** pages use `<header>`, `<nav>` and `<main>` landmarks and real headings
* **Accessible tables:** table headers use `scope="col"`, and icon-only action columns have a visually hidden header
* **Announced updates:** errors use `role="alert"` and save messages use `role="status"` with `aria-live`, so screen readers announce changes made by AJAX
* **Labelled dialogs:** each dialog is named by its heading through `aria-labelledby`

## AI Disclosure

### Tools Used
* **ChatGPT**
* **Claude**
* **Codex**

### How We Used Them

* **Proposal:** we used AI to help decide our technology list and to see examples of UML design.
* **Frontend design (Claude, ChatGPT):** none of us are graphic designers, so we used AI to help us choose a color theme. It also walked us through how to design and build the CSS, including how to override Bootstrap's variables.
* **Documentation (Claude, Codex):** we used AI to help write the XML documentation for our API, and the developer comments on our entities, especially `ApplicationUser`.
* **Testing (Claude, Codex):** our most extensive use of AI was building out test cases that check the API's and the web app's outputs.

### What We Gained

* How to re-theme Bootstrap from one set of CSS variables instead of overriding each component
* How XML documentation comments describe each class, method and parameter
* How to test a real ASP.NET Core app in memory, and how to check that each role gets the right `401` or `403`

### Our Rules for Usage

We never trusted AI output blindly. We read, tested and understood every suggestion before it went into our code, and used AI to learn what we didn't know rather than to write the application for us.

<sub>Made for ETSU CSCI-3110 (Advanced Topics in Web Development)</sub>
