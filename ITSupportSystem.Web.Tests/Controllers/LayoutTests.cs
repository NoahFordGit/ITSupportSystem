using System.Text.RegularExpressions;
using ITSupportSystem.Core.Constants;
using ITSupportSystem.Web.Tests.Infrastructure;

namespace ITSupportSystem.Web.Tests.Controllers;

/// <summary>The shared navbar in _Layout.cshtml, checked through the Tickets page.</summary>
public class LayoutTests : WebTestBase
{
    private async Task<string> NavbarHtmlAsync()
    {
        var html = await ReadHtmlAsync(await Client.GetAsync("/Ticket"));
        var start = html.IndexOf("<nav", StringComparison.Ordinal);
        var end = html.IndexOf("</nav>", start, StringComparison.Ordinal);
        Assert.True(start >= 0 && end > start, "The page has no navbar.");
        return html[start..end];
    }

    [Fact]
    public async Task Navbar_ShowsAdminLink_ForAdmin()
    {
        await LogInAsAsync(Roles.Admin);

        var nav = await NavbarHtmlAsync();

        Assert.Contains("href=\"/Admin/Users\"", nav);
    }

    [Theory]
    [InlineData(Roles.User)]
    [InlineData(Roles.Staff)]
    public async Task Navbar_HidesAdminLink_ForNonAdmins(string role)
    {
        await LogInAsAsync(role);

        var nav = await NavbarHtmlAsync();

        Assert.DoesNotContain("/Admin/Users", nav);
    }

    [Fact]
    public async Task Navbar_HasHomeAndTicketsLinks()
    {
        await LogInAsync();

        var nav = await NavbarHtmlAsync();

        Assert.Contains("href=\"/\"", nav);
        Assert.Contains("href=\"/Ticket\"", nav);
    }

    [Fact]
    public async Task Navbar_BrandIsPlainText_NotALink()
    {
        await LogInAsync();

        var nav = await NavbarHtmlAsync();

        // [^>]* allows the b-xxxx attribute that scoped CSS (_Layout.cshtml.css) adds
        Assert.Matches("<span[^>]*class=\"navbar-brand\"[^>]*>Resolve.</span>", nav);
        Assert.DoesNotMatch("<a [^>]*class=\"navbar-brand\"", nav);
    }

    [Fact]
    public async Task Navbar_ShowsSignedInUsersName()
    {
        var user = SampleUser();
        await LogInAsync(user);

        var nav = await NavbarHtmlAsync();

        Assert.Contains($"{user.FirstName} {user.LastName}", nav);
    }

    [Fact]
    public async Task Navbar_LogoutIsAPostForm_WithAntiforgeryToken()
    {
        await LogInAsync();

        var nav = await NavbarHtmlAsync();

        // Logout is [HttpPost][ValidateAntiForgeryToken], so a plain link would not work
        var form = Regex.Match(nav, "<form[^>]*action=\"/Account/Logout\"[^>]*>");
        Assert.True(form.Success, "No form posting to /Account/Logout in the navbar.");
        Assert.Contains("method=\"post\"", form.Value);
        Assert.Contains("name=\"__RequestVerificationToken\"", nav);
    }
}
