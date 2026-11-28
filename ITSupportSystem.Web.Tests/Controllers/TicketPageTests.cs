using System.Text.RegularExpressions;
using ITSupportSystem.Core.Constants;
using ITSupportSystem.Web.Tests.Infrastructure;

namespace ITSupportSystem.Web.Tests.Controllers;

/// <summary>
/// GET /Ticket: what the page hands to ticket.js for each role. The script uses
/// data-can-see-all to choose between api/tickets and api/tickets/mine, and only
/// adds Delete buttons when the delete dialog exists.
/// </summary>
public class TicketPageTests : WebTestBase
{
    private async Task<string> TicketPageAsync(string role)
    {
        await LogInAsAsync(role);
        return await ReadHtmlAsync(await Client.GetAsync("/Ticket"));
    }

    [Theory]
    [InlineData(Roles.User, "false")]
    [InlineData(Roles.Staff, "true")]
    [InlineData(Roles.Admin, "true")]
    public async Task TicketPage_CanSeeAll_OnlyForStaffAndAdmin(string role, string expected)
    {
        var html = await TicketPageAsync(role);

        Assert.Contains($"data-can-see-all=\"{expected}\"", html);
    }

    [Fact]
    public async Task TicketPage_PassesApiAddressTokenAndUserIdToScript()
    {
        var html = await TicketPageAsync(Roles.User);

        Assert.Contains("id=\"ticketApp\"", html);
        Assert.Contains("data-api-base=\"http://fake-api/\"", html);
        Assert.Contains($"data-api-token=\"{FakeAccessToken}\"", html);
        Assert.Contains($"data-current-user-id=\"{SampleUser().Id}\"", html);
    }

    [Fact]
    public async Task TicketPage_LoadsTicketScriptAsModule()
    {
        var html = await TicketPageAsync(Roles.User);

        Assert.Matches("<script type=\"module\" src=\"/js/Ticket/ticket.js(\\?v=[^\"]+)?\"", html);
    }

    [Theory]
    [InlineData(Roles.User, false)]
    [InlineData(Roles.Staff, true)]
    [InlineData(Roles.Admin, true)]
    public async Task TicketPage_StatusField_OnlyForStaffAndAdmin(string role, bool shown)
    {
        var html = await TicketPageAsync(role);

        Assert.Equal(shown, html.Contains("name=\"Status\""));
    }

    [Theory]
    [InlineData(Roles.User, false)]
    [InlineData(Roles.Staff, false)]
    [InlineData(Roles.Admin, true)]
    public async Task TicketPage_DeleteDialog_OnlyForAdmin(string role, bool shown)
    {
        var html = await TicketPageAsync(role);

        Assert.Equal(shown, html.Contains("id=\"deleteDialog\""));
    }

    [Fact]
    public async Task TicketPage_HasCreateAndEditDialogs()
    {
        var html = await TicketPageAsync(Roles.User);

        Assert.Contains("<dialog id=\"createDialog\"", html);
        Assert.Contains("<dialog id=\"editDialog\"", html);
        FormTag(html, "createTicketForm");
        FormTag(html, "editTicketForm");
    }

    [Fact]
    public async Task TicketPage_TableHasFiveColumns_WithoutIdColumn()
    {
        var html = await TicketPageAsync(Roles.User);

        var thead = Regex.Match(html, "<thead>(.*?)</thead>", RegexOptions.Singleline).Groups[1].Value;
        Assert.Equal(5, Regex.Matches(thead, "<th ").Count);
        Assert.DoesNotContain(">Id<", thead);
        Assert.Contains("colspan=\"5\"", html);
    }
}
