using Microsoft.AspNetCore.Mvc;
using PbirsAudit.Server.Services;

namespace PbirsAudit.Server.Controllers
{
    /// <summary>
    /// The main audit API ("api/pbiserver"). Every endpoint is a thin, read-only wrapper
    /// around <see cref="IPbiAuditService"/>, which runs the actual SQL against the report
    /// server's ExecutionLog3 view. Endpoints share a common shape: an optional
    /// <c>days</c> query parameter for the look-back window, a try/catch that funnels
    /// failures through <see cref="HandleError"/>, and a JSON list result.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    public class PbiServerController : ControllerBase
    {
        /// <summary>Executes the audit queries against the ReportServer database.</summary>
        private readonly IPbiAuditService _audit;

        /// <summary>Used to log unexpected (non-configuration) failures server-side.</summary>
        private readonly ILogger<PbiServerController> _logger;

        /// <summary>Constructor; dependencies are injected by the ASP.NET Core DI container.</summary>
        /// <param name="audit">Service that runs the ExecutionLog3 queries.</param>
        /// <param name="logger">Logger for surfacing query failures in server logs.</param>
        public PbiServerController(IPbiAuditService audit, ILogger<PbiServerController> logger)
        {
            _audit = audit;
            _logger = logger;
        }

        /// <summary>
        /// Sanitizes the caller-supplied look-back window. Anything outside 1–730 days
        /// (i.e. up to two years) silently falls back to the 90-day default rather than
        /// erroring — the value ends up in a SQL DATEADD, so bounding it also guards
        /// against nonsense input like 0, negatives, or int.MaxValue.
        /// </summary>
        private static int ClampDays(int days) => days is < 1 or > 730 ? 90 : days;

        /// <summary>
        /// Shared error translation for all endpoints:
        /// InvalidOperationException means "no connection configured yet" (thrown by the
        /// audit service) and maps to 503 Service Unavailable so the client can prompt the
        /// user to open Settings; everything else is logged and returned as a generic 500
        /// so raw SQL/driver error details are never leaked to the browser.
        /// </summary>
        /// <param name="ex">The exception caught by the calling endpoint.</param>
        /// <param name="action">Short human-readable name of the endpoint, used in the log and the 500 message.</param>
        private IActionResult HandleError(Exception ex, string action)
        {
            if (ex is InvalidOperationException)   // connection not configured
                return StatusCode(503, new { message = ex.Message });

            _logger.LogError(ex, "PbiServerController.{Action} failed", action);
            return StatusCode(500, new { message = $"An error occurred while retrieving {action} data." });
        }

        /// <summary>
        /// GET api/pbiserver/adoption — per-report open counts, unique-user counts, and
        /// first/last open times over the look-back window. Powers the main adoption table.
        /// </summary>
        /// <param name="days">Look-back window in days (1–730; out-of-range values become 90).</param>
        /// <returns>200 with a list of <see cref="Models.ReportAdoptionItem"/>, most-opened first.</returns>
        [HttpGet("adoption")]
        public async Task<IActionResult> Adoption([FromQuery] int days = 90)
        {
            try { return Ok(await _audit.GetAdoptionAsync(ClampDays(days))); }
            catch (Exception ex) { return HandleError(ex, "adoption"); }
        }

        /// <summary>
        /// GET api/pbiserver/adoption/daily — total report opens bucketed by calendar day,
        /// used to draw the opens-over-time trend chart.
        /// </summary>
        /// <param name="days">Look-back window in days (1–730; out-of-range values become 90).</param>
        /// <returns>200 with a list of <see cref="Models.OpensPerDayItem"/> in chronological order.</returns>
        [HttpGet("adoption/daily")]
        public async Task<IActionResult> OpensPerDay([FromQuery] int days = 90)
        {
            try { return Ok(await _audit.GetOpensPerDayAsync(ClampDays(days))); }
            catch (Exception ex) { return HandleError(ex, "opens-per-day"); }
        }

        /// <summary>
        /// GET api/pbiserver/adoption/users — drill-down for a single report: which users
        /// opened it and how often. <paramref name="itemPath"/> is the catalog path of the
        /// report (e.g. "/Finance/Weekly Sales") as returned by the adoption endpoint.
        /// </summary>
        /// <param name="itemPath">Catalog path identifying the report; required.</param>
        /// <param name="days">Look-back window in days (1–730; out-of-range values become 90).</param>
        /// <returns>
        /// 400 when <paramref name="itemPath"/> is missing; otherwise 200 with a list of
        /// <see cref="Models.ReportAdoptionUserItem"/> ordered by opens descending.
        /// </returns>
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

        /// <summary>
        /// GET api/pbiserver/refresh — individual dataset refresh events (scheduled and
        /// on-demand), newest first.
        /// </summary>
        /// <param name="days">Look-back window in days (1–730; out-of-range values become 90).</param>
        /// <param name="failedOnly">When true, only refreshes whose Status is not 'rsSuccess' are returned.</param>
        /// <param name="top">Optional cap on the number of rows; 0 (the default) means no cap.</param>
        /// <returns>200 with a list of <see cref="Models.RefreshEventItem"/>.</returns>
        [HttpGet("refresh")]
        public async Task<IActionResult> Refresh([FromQuery] int days = 90, [FromQuery] bool failedOnly = false, [FromQuery] int top = 0)
        {
            try { return Ok(await _audit.GetRefreshEventsAsync(ClampDays(days), failedOnly, top)); }
            catch (Exception ex) { return HandleError(ex, "refresh events"); }
        }

        /// <summary>
        /// GET api/pbiserver/refresh/summary — refresh history rolled up per report:
        /// counts, success/failure split, and average duration over the window.
        /// </summary>
        /// <param name="days">Look-back window in days (1–730; out-of-range values become 90).</param>
        /// <returns>200 with a list of <see cref="Models.RefreshSummaryItem"/>, most recently refreshed first.</returns>
        [HttpGet("refresh/summary")]
        public async Task<IActionResult> RefreshSummary([FromQuery] int days = 90)
        {
            try { return Ok(await _audit.GetRefreshSummaryAsync(ClampDays(days))); }
            catch (Exception ex) { return HandleError(ex, "refresh summary"); }
        }
    }
}
