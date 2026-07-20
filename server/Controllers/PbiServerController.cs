using Microsoft.AspNetCore.Mvc;
using PbirsAudit.Server.Services;

namespace PbirsAudit.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class PbiServerController : ControllerBase
    {
        private readonly IPbiAuditService _audit;
        private readonly ILogger<PbiServerController> _logger;

        public PbiServerController(IPbiAuditService audit, ILogger<PbiServerController> logger)
        {
            _audit = audit;
            _logger = logger;
        }

        private static int ClampDays(int days) => days is < 1 or > 730 ? 90 : days;

        private IActionResult HandleError(Exception ex, string action)
        {
            if (ex is InvalidOperationException)   // connection not configured
                return StatusCode(503, new { message = ex.Message });

            _logger.LogError(ex, "PbiServerController.{Action} failed", action);
            return StatusCode(500, new { message = $"An error occurred while retrieving {action} data." });
        }

        [HttpGet("adoption")]
        public async Task<IActionResult> Adoption([FromQuery] int days = 90)
        {
            try { return Ok(await _audit.GetAdoptionAsync(ClampDays(days))); }
            catch (Exception ex) { return HandleError(ex, "adoption"); }
        }

        [HttpGet("adoption/daily")]
        public async Task<IActionResult> OpensPerDay([FromQuery] int days = 90)
        {
            try { return Ok(await _audit.GetOpensPerDayAsync(ClampDays(days))); }
            catch (Exception ex) { return HandleError(ex, "opens-per-day"); }
        }

        [HttpGet("adoption/users")]
        public async Task<IActionResult> AdoptionUsers([FromQuery] string? itemPath = null, [FromQuery] int days = 90)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(itemPath)) return BadRequest(new { message = "itemPath is required." });
                return Ok(await _audit.GetAdoptionUsersAsync(itemPath, ClampDays(days)));
            }
            catch (Exception ex) { return HandleError(ex, "per-user adoption"); }
        }

        [HttpGet("refresh")]
        public async Task<IActionResult> Refresh([FromQuery] int days = 90, [FromQuery] bool failedOnly = false, [FromQuery] int top = 0)
        {
            try { return Ok(await _audit.GetRefreshEventsAsync(ClampDays(days), failedOnly, top)); }
            catch (Exception ex) { return HandleError(ex, "refresh events"); }
        }

        [HttpGet("refresh/summary")]
        public async Task<IActionResult> RefreshSummary([FromQuery] int days = 90)
        {
            try { return Ok(await _audit.GetRefreshSummaryAsync(ClampDays(days))); }
            catch (Exception ex) { return HandleError(ex, "refresh summary"); }
        }
    }
}
