using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ITSupportSystem.Web.Controllers;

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

    [Authorize]
    public IActionResult Details(int id)
    {
        if (id <= 0)
            return NotFound();

        ViewData["ApiBaseAddress"] = _config["Api:BaseUrl"];
        return View(id);
    } //End method

} // End method