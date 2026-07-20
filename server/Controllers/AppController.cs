using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using PbirsAudit.Server.Services;

namespace PbirsAudit.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AppController : ControllerBase
    {
        private readonly IConnectionSettingsService _settings;

        public AppController(IConnectionSettingsService settings)
        {
            _settings = settings;
        }

        /// <summary>App/version info plus which report server the dashboard is pointed at.</summary>
        [HttpGet("info")]
        public IActionResult GetInfo()
        {
            var version = typeof(Program).Assembly.GetName().Version?.ToString(3) ?? "1.0.0";

            string? host = null, database = null;
            var connectionString = _settings.GetConnectionString();
            if (!string.IsNullOrEmpty(connectionString))
            {
                try
                {
                    var b = new SqlConnectionStringBuilder(connectionString);
                    host = b.DataSource;
                    database = b.InitialCatalog;
                }
                catch { /* best effort */ }
            }

            return Ok(new
            {
                appName = "PBIRS Audit Dashboard",
                version,
                reportServer = new
                {
                    configured = _settings.IsConfigured,
                    host,
                    database,
                },
            });
        }
    }
}
