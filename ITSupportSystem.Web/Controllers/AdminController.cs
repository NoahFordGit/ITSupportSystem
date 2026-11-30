using ITSupportSystem.Core.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ITSupportSystem.Web.Controllers;

[Authorize( Policy = Policies.RequireAdmin)]
public class AdminController(IConfiguration config) : Controller
{
    private readonly IConfiguration _config = config;

    public IActionResult Users()
    {
        ViewData["ApiBaseAddress"] = _config["API:BaseUrl"];
        ViewData["ApiToken"] = User.FindFirst("access_token")?.Value;

        return View();
    }
}