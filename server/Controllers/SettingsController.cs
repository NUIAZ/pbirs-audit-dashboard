using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using PbirsAudit.Server.Helpers;
using PbirsAudit.Server.Models;
using PbirsAudit.Server.Services;

namespace PbirsAudit.Server.Controllers
{
    /// <summary>
    /// Backs the Settings page ("api/settings"): read, save, and test the connection to
    /// the report server's catalog database. Two security-minded conventions run through
    /// this controller:
    /// (1) the stored password is never echoed back to the client — responses use
    ///     <see cref="ConnectionSettingsDto"/>, which carries only a <c>HasPassword</c>
    ///     flag, so the secret can't be read back out of the API or leak into browser
    ///     dev tools; and
    /// (2) an empty password on an incoming update means "keep the stored one", which is
    ///     what lets the client omit the password field safely on every save/test.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    public class SettingsController : ControllerBase
    {
        /// <summary>Persists settings to App_Data/connection.json and builds connection strings.</summary>
        private readonly IConnectionSettingsService _settings;

        /// <summary>Used to log connection-test failures for server-side diagnostics.</summary>
        private readonly ILogger<SettingsController> _logger;

        /// <summary>Constructor; dependencies are injected by the ASP.NET Core DI container.</summary>
        /// <param name="settings">Singleton settings store.</param>
        /// <param name="logger">Logger for test-connection diagnostics.</param>
        public SettingsController(IConnectionSettingsService settings, ILogger<SettingsController> logger)
        {
            _settings = settings;
            _logger = logger;
        }

        /// <summary>
        /// GET api/settings — the current settings as a password-free DTO, used to
        /// pre-populate the Settings form.
        /// </summary>
        [HttpGet]
        public IActionResult Get() => Ok(ToDto());

        /// <summary>
        /// PUT api/settings — validates and saves new connection settings. The save is not
        /// gated on a successful connection test; the client offers testing separately via
        /// POST api/settings/test.
        /// </summary>
        /// <param name="update">The submitted form values; an empty password keeps the stored one.</param>
        /// <returns>400 with a message on validation failure; otherwise 200 with the saved settings as a password-free DTO.</returns>
        [HttpPut]
        public IActionResult Update([FromBody] ConnectionSettingsUpdate update)
        {
            var error = Validate(update);
            if (error != null) return BadRequest(new { message = error });

            _settings.Save(ToSettings(update));
            return Ok(ToDto());
        }

        /// <summary>
        /// Tests a connection without saving it. Uses the request body's values; an empty
        /// password falls back to the stored one so users can re-test without re-typing it.
        /// Note that failures are still returned as HTTP 200 with <c>Ok = false</c> — a
        /// failed test is an expected outcome the UI renders inline, not an API error.
        /// </summary>
        /// <param name="update">The candidate settings to test (not persisted).</param>
        /// <returns>200 with a <see cref="TestConnectionResult"/> describing success or the failure reason.</returns>
        [HttpPost("test")]
        public async Task<IActionResult> Test([FromBody] ConnectionSettingsUpdate update)
        {
            var error = Validate(update);
            if (error != null) return Ok(new TestConnectionResult { Ok = false, Message = error });

            var connectionString = _settings.BuildConnectionString(ToSettings(update));

            try
            {
                // Probe the two catalog objects the dashboard reads. This does more than
                // "can I log in": it verifies the account can actually SELECT from
                // dbo.ExecutionLog3 and dbo.Catalog, and the row counts double as a sanity
                // check that this really is a ReportServer database with recent activity.
                var logRows = await DbHelper.ExecuteScalarIntAsync(connectionString,
                    "SELECT COUNT(*) FROM dbo.ExecutionLog3 WHERE TimeStart >= DATEADD(DAY, -30, GETDATE())");
                var catalogItems = await DbHelper.ExecuteScalarIntAsync(connectionString,
                    "SELECT COUNT(*) FROM dbo.Catalog");

                return Ok(new TestConnectionResult
                {
                    Ok = true,
                    Message = $"Connected. {catalogItems:N0} catalog items; {logRows:N0} execution log entries in the last 30 days.",
                });
            }
            catch (SqlException ex)
            {
                // SQL Server errors (login failed, database not found, object missing, etc.)
                // carry messages that are genuinely useful to the person filling in the form,
                // so they are surfaced verbatim, prefixed to make the source clear.
                return Ok(new TestConnectionResult { Ok = false, Message = $"SQL error: {ex.Message}" });
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Connection test failed");
                return Ok(new TestConnectionResult { Ok = false, Message = ex.Message });
            }
        }

        /// <summary>
        /// Field-level validation shared by Update and Test. Returns a human-readable error
        /// message for the first problem found, or null when the update is acceptable.
        /// A password is deliberately NOT required for SQL auth here, because an empty
        /// password means "reuse the stored one" (see <see cref="ToSettings"/>).
        /// </summary>
        private static string? Validate(ConnectionSettingsUpdate update)
        {
            if (string.IsNullOrWhiteSpace(update.Server)) return "Server is required.";
            if (string.IsNullOrWhiteSpace(update.Database)) return "Database is required.";
            if (update.AuthMode is not ("sql" or "windows")) return "Auth mode must be 'sql' or 'windows'.";
            if (update.AuthMode == "sql" && string.IsNullOrWhiteSpace(update.Username)) return "Username is required for SQL authentication.";
            return null;
        }

        /// <summary>
        /// Maps an incoming update to the persisted settings shape. Empty password on the
        /// update means "keep the currently stored password" — since GET never returns the
        /// password, the client can only ever send it blank (keep) or freshly typed (replace).
        /// Server/database/username are trimmed to forgive copy-paste whitespace.
        /// </summary>
        private ConnectionSettings ToSettings(ConnectionSettingsUpdate update) => new()
        {
            Server = update.Server.Trim(),
            Database = update.Database.Trim(),
            AuthMode = update.AuthMode,
            Username = update.Username.Trim(),
            Password = string.IsNullOrEmpty(update.Password) ? _settings.Current?.Password : update.Password,
            TrustServerCertificate = update.TrustServerCertificate,
        };

        /// <summary>
        /// Builds the client-safe view of the current settings. The password itself is
        /// intentionally absent — only <c>HasPassword</c> is exposed, so the UI can show
        /// "a password is saved" without ever receiving the secret. Defaults ("ReportServer",
        /// SQL auth, trust-server-certificate) fill in when nothing has been saved yet.
        /// </summary>
        private ConnectionSettingsDto ToDto()
        {
            var s = _settings.Current;
            return new ConnectionSettingsDto
            {
                Server = s?.Server ?? "",
                Database = s?.Database ?? "ReportServer",
                AuthMode = s?.AuthMode ?? "sql",
                Username = s?.Username ?? "",
                TrustServerCertificate = s?.TrustServerCertificate ?? true,
                HasPassword = !string.IsNullOrEmpty(s?.Password),
                IsConfigured = _settings.IsConfigured,
                Source = _settings.Source,
            };
        }
    }
}
