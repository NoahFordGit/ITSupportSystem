using System.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using ITSupportSystem.Web.Models;
using Microsoft.AspNetCore.Authorization;

namespace ITSupportSystem.Web.Controllers;

[Authorize]
public class HomeController(IConfiguration config) : Controller
{
    private readonly IConfiguration _config = config;

    public IActionResult Index()
    {
        ViewData["ApiBaseAddress"] = _config["API:BaseUrl"];
        return View();
    }

    [AllowAnonymous]
    public IActionResult Privacy()
    {
        return View();
    }

    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    [AllowAnonymous]
    public IActionResult Error()
    {
        return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
    }
}
