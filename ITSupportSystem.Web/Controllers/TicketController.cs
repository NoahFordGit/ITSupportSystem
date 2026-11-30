using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ITSupportSystem.Web.Controllers;

[Authorize]
public class TicketController : Controller
{
    
    private readonly IConfiguration _config;

    public TicketController(IConfiguration config)
    {
        _config = config;
    } // End constructor


    public IActionResult Index()
    {
        ViewData["ApiBaseAddress"] = _config["API:BaseUrl"];
        return View();
    } // End method

    // Show the details page for one ticket. The API checks access when the page loads it.
    public IActionResult Details(int id)
    {
        if (id <= 0)
            return NotFound();

        ViewData["ApiBaseAddress"] = _config["Api:BaseUrl"];
        return View(id);
    } // End method

} // End method
