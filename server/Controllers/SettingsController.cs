using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using PbirsAudit.Server.Helpers;
using PbirsAudit.Server.Models;
using PbirsAudit.Server.Services;

namespace PbirsAudit.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class SettingsController : ControllerBase
    {
        private readonly IConnectionSettingsService _settings;
        private readonly ILogger<SettingsController> _logger;

        public SettingsController(IConnectionSettingsService settings, ILogger<SettingsController> logger)
        {
            _settings = settings;
            _logger = logger;
        }

        [HttpGet]
        public IActionResult Get() => Ok(ToDto());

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
        /// </summary>
        [HttpPost("test")]
        public async Task<IActionResult> Test([FromBody] ConnectionSettingsUpdate update)
        {
            var error = Validate(update);
            if (error != null) return Ok(new TestConnectionResult { Ok = false, Message = error });

            var connectionString = _settings.BuildConnectionString(ToSettings(update));

            try
            {
                // Probe the two catalog objects the dashboard reads.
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
                return Ok(new TestConnectionResult { Ok = false, Message = $"SQL error: {ex.Message}" });
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Connection test failed");
                return Ok(new TestConnectionResult { Ok = false, Message = ex.Message });
            }
        }

        private static string? Validate(ConnectionSettingsUpdate update)
        {
            if (string.IsNullOrWhiteSpace(update.Server)) return "Server is required.";
            if (string.IsNullOrWhiteSpace(update.Database)) return "Database is required.";
            if (update.AuthMode is not ("sql" or "windows")) return "Auth mode must be 'sql' or 'windows'.";
            if (update.AuthMode == "sql" && string.IsNullOrWhiteSpace(update.Username)) return "Username is required for SQL authentication.";
            return null;
        }

        /// <summary>Empty password on the update means "keep the currently stored password".</summary>
        private ConnectionSettings ToSettings(ConnectionSettingsUpdate update) => new()
        {
            Server = update.Server.Trim(),
            Database = update.Database.Trim(),
            AuthMode = update.AuthMode,
            Username = update.Username.Trim(),
            Password = string.IsNullOrEmpty(update.Password) ? _settings.Current?.Password : update.Password,
            TrustServerCertificate = update.TrustServerCertificate,
        };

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
