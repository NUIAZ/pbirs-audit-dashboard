using System.Text.Json;
using Microsoft.Data.SqlClient;
using PbirsAudit.Server.Models;

namespace PbirsAudit.Server.Services
{
    /// <summary>
    /// Persists the report server connection entered on the Settings page to
    /// App_Data/connection.json (gitignored). An environment-supplied connection string
    /// (ReportServerDatabase:Connection) is used as a fallback when nothing has been saved,
    /// which suits container deployments where config comes from env vars. Because
    /// ASP.NET Core maps ":" in configuration keys to "__" in environment variable names,
    /// the variable to set is <c>ReportServerDatabase__Connection</c> (a full SQL Server
    /// connection string). Precedence: a saved file always wins over the environment value.
    /// Registered as a singleton, so the loaded settings act as a process-wide cache and
    /// the file is only read once at startup.
    /// </summary>
    public class ConnectionSettingsService : IConnectionSettingsService
    {
        /// <summary>Indented JSON so the on-disk connection.json stays human-readable/editable.</summary>
        private static readonly JsonSerializerOptions JsonOptions = new() { WriteIndented = true };

        /// <summary>Absolute path to App_Data/connection.json under the content root.</summary>
        private readonly string _filePath;

        /// <summary>Raw connection string from configuration, or null when not provided.</summary>
        private readonly string? _environmentConnection;

        /// <summary>Serializes Save() calls so concurrent saves can't interleave file writes.</summary>
        private readonly object _lock = new();

        /// <summary>In-memory copy of the saved settings; null until something is saved.</summary>
        private ConnectionSettings? _current;

        /// <summary>
        /// Resolves the settings file path, reads the optional environment/appsettings
        /// connection string, and eagerly loads any previously saved settings from disk.
        /// </summary>
        /// <param name="env">Provides ContentRootPath, under which App_Data lives.</param>
        /// <param name="configuration">
        /// Standard configuration stack — "ReportServerDatabase:Connection" can come from
        /// appsettings.json or the ReportServerDatabase__Connection environment variable.
        /// </param>
        public ConnectionSettingsService(IWebHostEnvironment env, IConfiguration configuration)
        {
            _filePath = Path.Combine(env.ContentRootPath, "App_Data", "connection.json");
            var envConn = configuration["ReportServerDatabase:Connection"];
            // Normalize blank/whitespace to null so IsConfigured/Source stay accurate.
            _environmentConnection = string.IsNullOrWhiteSpace(envConn) ? null : envConn;
            _current = Load();
        }

        /// <summary>Settings saved via the Settings page (file-backed), or null if none saved yet.</summary>
        public ConnectionSettings? Current => _current;

        /// <summary>True when a usable connection exists from either source (file or environment).</summary>
        public bool IsConfigured => _current != null || _environmentConnection != null;

        /// <summary>
        /// Where the active connection comes from: "file" (Settings page save) beats
        /// "environment" (env var / appsettings); null when neither is present.
        /// </summary>
        public string? Source =>
            _current != null ? "file" : _environmentConnection != null ? "environment" : null;

        /// <summary>
        /// The connection string the app should actually use right now: built from the
        /// saved settings when present, otherwise the environment-supplied string verbatim,
        /// otherwise null (the audit service turns that into a "not configured" error).
        /// </summary>
        public string? GetConnectionString()
        {
            var settings = _current;   // local copy so the null-check and use see the same reference
            if (settings != null) return BuildConnectionString(settings);
            return _environmentConnection;
        }

        /// <summary>
        /// Translates structured settings into a SQL Server connection string using
        /// SqlConnectionStringBuilder — which also handles escaping/quoting, so values
        /// containing ';' or '=' can't break out of their key (a small injection guard in
        /// its own right). Encryption is always requested; TrustServerCertificate controls
        /// whether the server's certificate must chain to a trusted CA, since PBIRS boxes
        /// commonly run with self-signed certs. A short 15-second connect timeout keeps
        /// the Settings "Test" button responsive when a host is unreachable.
        /// </summary>
        /// <param name="settings">The settings to encode; not persisted by this call.</param>
        /// <returns>A complete connection string ready for SqlConnection.</returns>
        public string BuildConnectionString(ConnectionSettings settings)
        {
            var b = new SqlConnectionStringBuilder
            {
                DataSource = settings.Server,
                InitialCatalog = settings.Database,
                TrustServerCertificate = settings.TrustServerCertificate,
                Encrypt = true,
                ConnectTimeout = 15,
                // Shows up in SQL Server's session views (e.g. sys.dm_exec_sessions),
                // making the dashboard's connections easy for DBAs to identify.
                ApplicationName = "PBIRS Audit Dashboard",
            };

            if (string.Equals(settings.AuthMode, "windows", StringComparison.OrdinalIgnoreCase))
            {
                // Windows/integrated auth: connect as the account the app pool or
                // process runs under; no username/password in the connection string.
                b.IntegratedSecurity = true;
            }
            else
            {
                // SQL authentication: explicit login credentials.
                b.UserID = settings.Username;
                b.Password = settings.Password ?? "";
            }

            return b.ConnectionString;
        }

        /// <summary>
        /// Writes the settings to App_Data/connection.json and updates the in-memory copy.
        /// The lock makes write-file-then-update-cache atomic with respect to concurrent
        /// saves. Note the password is stored in plain text in this file — which is why
        /// the file lives in gitignored App_Data and why deployments should protect that
        /// directory with filesystem permissions.
        /// </summary>
        /// <param name="settings">The full settings to persist, including the password.</param>
        public void Save(ConnectionSettings settings)
        {
            lock (_lock)
            {
                // First save on a fresh install: App_Data may not exist yet.
                Directory.CreateDirectory(Path.GetDirectoryName(_filePath)!);
                File.WriteAllText(_filePath, JsonSerializer.Serialize(settings, JsonOptions));
                _current = settings;
            }
        }

        /// <summary>
        /// Reads previously saved settings at startup. Any failure — missing file,
        /// malformed JSON, I/O error — yields null, i.e. "not configured yet", so a bad
        /// file can never prevent the app from starting; the user just re-enters the
        /// connection on the Settings page.
        /// </summary>
        private ConnectionSettings? Load()
        {
            try
            {
                if (!File.Exists(_filePath)) return null;
                return JsonSerializer.Deserialize<ConnectionSettings>(File.ReadAllText(_filePath));
            }
            catch
            {
                return null;   // unreadable/corrupt file — treat as unconfigured
            }
        }
    }
}
