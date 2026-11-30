using System.Net;
using System.Text.RegularExpressions;
using ITSupportSystem.Core.Constants;
using ITSupportSystem.Web.Tests.Infrastructure;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace ITSupportSystem.Web.Tests.Controllers;

/// <summary>GET /Admin/Users: who can open it, and what the page hands to admin-users.js.</summary>
public class AdminPageTests : WebTestBase
{
    private const string UsersPage = "/Admin/Users";

    // ---------- Who can open it ----------

    [Fact]
    public async Task UsersPage_Renders_ForAdmin()
    {
        await LogInAsAsync(Roles.Admin);

        var response = await Client.GetAsync(UsersPage);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
    }

    [Theory]
    [InlineData(Roles.User)]
    [InlineData(Roles.Staff)]
    public async Task UsersPage_IsDenied_ForNonAdmins(string role)
    {
        await LogInAsAsync(role);

        var response = await Client.GetAsync(UsersPage);

        // The RequireAdmin policy fails, so cookie auth redirects to its access-denied path
        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        Assert.StartsWith(AccessDeniedPath(), response.Headers.Location?.PathAndQuery);
    }

    // ---------- What the page gives the JavaScript ----------

    [Fact]
    public async Task UsersPage_PassesApiAddressTokenAndUserIdToScript()
    {
        await LogInAsAsync(Roles.Admin);

        var html = await ReadHtmlAsync(await Client.GetAsync(UsersPage));

        Assert.Contains("id=\"users\"", html);
        Assert.Contains("data-api-base=\"http://fake-api/\"", html);
        Assert.Contains($"data-api-token=\"{FakeAccessToken}\"", html);
        Assert.Contains($"data-current-user-id=\"{SampleUser().Id}\"", html);
    }

    [Fact]
    public async Task UsersPage_LoadsAdminScriptAsModule()
    {
        await LogInAsAsync(Roles.Admin);

        var html = await ReadHtmlAsync(await Client.GetAsync(UsersPage));

        Assert.Matches("<script type=\"module\" src=\"/js/Admin/admin-users.js(\\?v=[^\"]+)?\"", html);
    }

    [Fact]
    public async Task UsersPage_DoesNotCallApiOnTheServer()
    {
        // The list is fetched by the browser, so rendering the page only needs the login calls
        await LogInAsAsync(Roles.Admin);
        var callsAfterLogin = Api.Requests.Count;

        await Client.GetAsync(UsersPage);

        Assert.Equal(callsAfterLogin, Api.Requests.Count);
    }

    // ---------- Table and dialogs ----------

    [Fact]
    public async Task UsersPage_TableHasFiveColumnsAndLoadingRow()
    {
        await LogInAsAsync(Roles.Admin);

        var html = await ReadHtmlAsync(await Client.GetAsync(UsersPage));

        Assert.Contains("id=\"users-table\"", html);
        var thead = Regex.Match(html, "<thead>(.*?)</thead>", RegexOptions.Singleline).Groups[1].Value;
        Assert.Equal(5, Regex.Matches(thead, "<th ").Count);
        Assert.Contains("colspan=\"5\"", html);
        Assert.Contains("Loading", html);
    }

    [Fact]
    public async Task UsersPage_HasEditDialogWithEveryField()
    {
        await LogInAsAsync(Roles.Admin);

        var html = await ReadHtmlAsync(await Client.GetAsync(UsersPage));

        Assert.Contains("<dialog id=\"editDialog\"", html);
        FormTag(html, "editUserForm");

        // Names must match what admin-users.js reads from editForm.elements[...]
        foreach (var name in new[] { "Id", "UserName", "OriginalRole", "FirstName", "LastName", "Email", "PhoneNumber", "Role" })
        {
            Assert.Contains($"name=\"{name}\"", html);
        }
    }

    [Fact]
    public async Task UsersPage_RoleDropdownOffersEveryRole()
    {
        await LogInAsAsync(Roles.Admin);

        var html = await ReadHtmlAsync(await Client.GetAsync(UsersPage));

        // Values must match ChangeRoleRequest's [AllowedValues]
        Assert.Contains($"<option value=\"{Roles.User}\">", html);
        Assert.Contains($"<option value=\"{Roles.Staff}\">", html);
        Assert.Contains($"<option value=\"{Roles.Admin}\">", html);
    }

    [Fact]
    public async Task UsersPage_HasDeleteDialog()
    {
        await LogInAsAsync(Roles.Admin);

        var html = await ReadHtmlAsync(await Client.GetAsync(UsersPage));

        Assert.Contains("<dialog id=\"deleteDialog\"", html);
        FormTag(html, "deleteUserForm");
        Assert.Contains("id=\"deleteUserName\"", html);
    }

    private string AccessDeniedPath() =>
        Factory.Services
            .GetRequiredService<IOptionsMonitor<CookieAuthenticationOptions>>()
            .Get(CookieAuthenticationDefaults.AuthenticationScheme)
            .AccessDeniedPath.Value!;
}
