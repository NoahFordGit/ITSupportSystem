using System.Net;
using ITSupportSystem.Core.Constants;
using ITSupportSystem.Web.Tests.Infrastructure;

namespace ITSupportSystem.Web.Tests.Controllers;

/// <summary>GET requests: do the pages render, and with the right pieces?</summary>
public class PageTests : WebTestBase
{
    [Fact]
    public async Task LoginPage_Renders_WithoutLoggingIn()
    {
        var response = await Client.GetAsync("/Account/Login");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task ErrorPage_Renders_WithoutLoggingIn()
    {
        // [AllowAnonymous] on HomeController.Error, so a logged-out user still sees it
        var response = await Client.GetAsync("/Home/Error");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task PrivacyPage_Renders_WithoutLoggingIn()
    {
        // [AllowAnonymous] on HomeController.Privacy, so the login page can link to it
        var response = await Client.GetAsync("/Home/Privacy");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
    }

    // [Authorize] on HomeController, TicketController and AdminController
    [Theory]
    [InlineData("/")]
    [InlineData("/Ticket")]
    [InlineData("/Admin/Users")]
    public async Task ProtectedPage_RedirectsToLogin_WhenLoggedOut(string url)
    {
        var response = await Client.GetAsync(url);

        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        Assert.StartsWith("/Account/Login", response.Headers.Location?.PathAndQuery);
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/Home/Privacy")]
    [InlineData("/Ticket")]
    public async Task ProtectedPage_Renders_WhenLoggedIn(string url)
    {
        await LogInAsync();

        var response = await Client.GetAsync(url);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
    }

    // ---------- Home dashboard ----------

    [Theory]
    [InlineData(Roles.User, "My tickets", "Create ticket", "/Ticket?create=true")]
    [InlineData(Roles.Staff, "Available tickets", "View my tickets", "/Ticket?filter=assigned")]
    [InlineData(Roles.Admin, "All tickets", "Review now", "/Ticket?filter=overdue")]
    public async Task Home_ShowsTheCurrentRolesQueueAndAction(string role, string heading, string action, string url)
    {
        await LogInAsAsync(role);

        var html = await Client.GetStringAsync("/");

        Assert.Contains($"data-role=\"{role}\"", html);
        Assert.Contains($"data-api-token=\"{FakeAccessToken}\"", html);
        Assert.Contains("data-details-url=\"/Ticket/Details\"", html);
        Assert.Contains($"aria-label=\"{heading}\"", html);
        Assert.Contains($"href=\"{url}\">{action}</a>", html);
        Assert.Contains("/js/Home/home.js", html);
    }

    [Theory]
    [InlineData(Roles.Staff, "assigned", "Active tickets assigned to you")]
    [InlineData(Roles.Admin, "overdue", "Overdue tickets")]
    [InlineData(Roles.User, "assigned", "Tickets")]
    [InlineData(Roles.Staff, "overdue", "Tickets")]
    public async Task TicketList_OnlyAppliesDashboardFiltersForTheMatchingRole(string role, string filter, string heading)
    {
        await LogInAsAsync(role);

        var html = await Client.GetStringAsync($"/Ticket?filter={filter}");

        Assert.Contains($"<h1>{heading}</h1>", html);
        var expectedFilter = heading == "Tickets" ? "" : filter;
        Assert.Contains($"data-filter=\"{expectedFilter}\"", html);
    }

    [Fact]
    public async Task UnknownPage_Returns404()
    {
        var response = await Client.GetAsync("/Nope/Nothing");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task LoginPage_HasBothForms_WithLoginShowing()
    {
        var html = await ReadHtmlAsync(await Client.GetAsync("/Account/Login"));

        Assert.False(IsHidden(FormTag(html, "login-form")));
        Assert.True(IsHidden(FormTag(html, "register-form")));
    }

    [Fact]
    public async Task LoginPage_FormsPostToTheRightActions()
    {
        var html = await ReadHtmlAsync(await Client.GetAsync("/Account/Login"));

        Assert.Contains("action=\"/Account/Login\"", FormTag(html, "login-form"));
        Assert.Contains("action=\"/Account/Register\"", FormTag(html, "register-form"));
    }

    [Fact]
    public async Task LoginPage_LoginTabIsActive()
    {
        var html = await ReadHtmlAsync(await Client.GetAsync("/Account/Login"));

        Assert.Contains("class=\"tab active\" data-target=\"login-form\"", html);
        Assert.DoesNotContain("class=\"tab active\" data-target=\"register-form\"", html);
    }

    [Fact]
    public async Task LoginPage_HasEveryInput()
    {
        var html = await ReadHtmlAsync(await Client.GetAsync("/Account/Login"));

        // Names must match the [Bind(Prefix = ...)] on the POST actions
        Assert.Contains("name=\"Login.Email\"", html);
        Assert.Contains("name=\"Login.Password\"", html);
        Assert.Contains("name=\"Login.RememberMe\"", html);
        Assert.Contains("name=\"Register.FirstName\"", html);
        Assert.Contains("name=\"Register.LastName\"", html);
        Assert.Contains("name=\"Register.Email\"", html);
        Assert.Contains("name=\"Register.Password\"", html);
    }

    [Fact]
    public async Task LoginPage_PasswordInputsAreMasked()
    {
        var html = await ReadHtmlAsync(await Client.GetAsync("/Account/Login"));

        Assert.Matches("<input[^>]*type=\"password\"[^>]*name=\"Login.Password\"", html);
        Assert.Matches("<input[^>]*type=\"password\"[^>]*name=\"Register.Password\"", html);
    }

    [Fact]
    public async Task LoginPage_HasAntiforgeryToken()
    {
        var token = await GetAntiforgeryTokenAsync();

        Assert.False(string.IsNullOrWhiteSpace(token));
    }

    [Fact]
    public async Task LoginPage_UsesAuthLayoutAndScript()
    {
        var html = await ReadHtmlAsync(await Client.GetAsync("/Account/Login"));

        Assert.Contains("<title>Login - ITSupportSystem.Web</title>", html);
        Assert.Contains("/css/auth.css", html);
        Assert.Contains("/js/auth.js", html);
    }

    [Theory]
    [InlineData("/css/theme.css")]
    [InlineData("/css/auth.css")]
    [InlineData("/js/auth.js")]
    [InlineData("/js/Home/home.js")]
    [InlineData("/css/site.css")]
    [InlineData("/js/Ticket/ticket.js")]
    [InlineData("/js/Ticket/TicketRepository.js")]
    [InlineData("/js/Ticket/ticketQueue.js")]
    [InlineData("/js/Admin/admin-users.js")]
    [InlineData("/js/Admin/UserRepository.js")]
    public async Task StaticFile_IsServed(string url)
    {
        var response = await Client.GetAsync(url);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // ---------- Ticket Details ----------

    [Fact]
    public async Task TicketDetails_RequiresSignIn()
    {
        var response = await Client.GetAsync("/Ticket/Details/42");
        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        Assert.StartsWith("/Account/Login", response.Headers.Location?.PathAndQuery);
    }

    [Fact]
    public async Task TicketDetails_RendersOverviewForRequestedTicket()
    {
        await LogInAsync();

        var html = await Client.GetStringAsync("/Ticket/Details/42");

        Assert.Contains("data-ticket-id=\"42\"", html);
        Assert.Contains("id=\"ticketOverviewHeading\"", html);
        Assert.Contains("/js/Ticket/details.js", html);
    }

    [Theory]
    [InlineData(Roles.User, false)]
    [InlineData(Roles.Staff, true)]
    [InlineData(Roles.Admin, true)]
    public async Task TicketDetails_RendersControlsForTheCurrentRole(string role, bool canManage)
    {
        await LogInAsAsync(role);

        var html = await Client.GetStringAsync("/Ticket/Details/42");

        Assert.Contains("id=\"ticketEditForm\"", html);
        Assert.Contains("id=\"ticketComments\"", html);
        // Staff and Admin see status and logs. Only Admin can delete entries.
        Assert.Equal(canManage, html.Contains("id=\"ticketStatusForm\""));
        Assert.Equal(canManage, html.Contains("id=\"ticketLogs\""));
        Assert.Contains($"data-can-delete=\"{(role == Roles.Admin).ToString().ToLowerInvariant()}\"", html);
    }

    [Fact]
    public async Task TicketList_ExposesDetailsRouteForTicketLinks()
    {
        // The ticket index is protected by the controller's authorization attribute.
        await LogInAsync();

        var html = await Client.GetStringAsync("/Ticket");

        Assert.Contains("data-details-url=\"/Ticket/Details\"", html);
    }

}
