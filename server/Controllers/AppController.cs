using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using PbirsAudit.Server.Services;

namespace PbirsAudit.Server.Controllers
{
    /// <summary>
    /// Read-only metadata endpoint ("api/app"). The React client calls this on startup to
    /// display the app version and to show which report server database the dashboard is
    /// currently pointed at (host + database name only — never any credentials).
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    public class AppController : ControllerBase
    {
        /// <summary>Provides the active connection string and configuration state.</summary>
        private readonly IConnectionSettingsService _settings;

        /// <summary>Constructor; dependencies are injected by the ASP.NET Core DI container.</summary>
        /// <param name="settings">Singleton holding the saved/environment connection settings.</param>
        public AppController(IConnectionSettingsService settings)
        {
            _settings = settings;
        }

        /// <summary>App/version info plus which report server the dashboard is pointed at.</summary>
        /// <returns>
        /// JSON with the app name, a three-part assembly version, and a
        /// <c>reportServer</c> object: whether a connection is configured plus the
        /// server host and database name parsed from the connection string.
        /// </returns>
        [HttpGet("info")]
        public IActionResult GetInfo()
        {
            // Three-part version (major.minor.build) from the compiled assembly; falls back
            // to a fixed default if the assembly carries no version metadata.
            var version = typeof(Program).Assembly.GetName().Version?.ToString(3) ?? "1.0.0";

            string? host = null, database = null;
            var connectionString = _settings.GetConnectionString();
            if (!string.IsNullOrEmpty(connectionString))
            {
                try
                {
                    // Parse the connection string rather than exposing it raw: only the
                    // DataSource (server/host) and InitialCatalog (database name) are safe
                    // to show in the UI. The user id / password never leave the server.
                    var b = new SqlConnectionStringBuilder(connectionString);
                    host = b.DataSource;
                    database = b.InitialCatalog;
                }
                catch { /* best effort — a malformed connection string (possible when it
                           comes from an environment variable) just leaves host/database
                           null instead of failing the whole info endpoint */ }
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
