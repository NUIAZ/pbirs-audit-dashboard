using System.Text.Json;
using Microsoft.Data.SqlClient;
using PbirsAudit.Server.Models;

namespace PbirsAudit.Server.Services
{
    /// <summary>
    /// Persists the report server connection entered on the Settings page to
    /// App_Data/connection.json (gitignored). An environment-supplied connection string
    /// (ReportServerDatabase:Connection) is used as a fallback when nothing has been saved,
    /// which suits container deployments where config comes from env vars.
    /// </summary>
    public class ConnectionSettingsService : IConnectionSettingsService
    {
        private static readonly JsonSerializerOptions JsonOptions = new() { WriteIndented = true };

        private readonly string _filePath;
        private readonly string? _environmentConnection;
        private readonly object _lock = new();
        private ConnectionSettings? _current;

        public ConnectionSettingsService(IWebHostEnvironment env, IConfiguration configuration)
        {
            _filePath = Path.Combine(env.ContentRootPath, "App_Data", "connection.json");
            var envConn = configuration["ReportServerDatabase:Connection"];
            _environmentConnection = string.IsNullOrWhiteSpace(envConn) ? null : envConn;
            _current = Load();
        }

        public ConnectionSettings? Current => _current;

        public bool IsConfigured => _current != null || _environmentConnection != null;

        public string? Source =>
            _current != null ? "file" : _environmentConnection != null ? "environment" : null;

        public string? GetConnectionString()
        {
            var settings = _current;
            if (settings != null) return BuildConnectionString(settings);
            return _environmentConnection;
        }

        public string BuildConnectionString(ConnectionSettings settings)
        {
            var b = new SqlConnectionStringBuilder
            {
                DataSource = settings.Server,
                InitialCatalog = settings.Database,
                TrustServerCertificate = settings.TrustServerCertificate,
                Encrypt = true,
                ConnectTimeout = 15,
                ApplicationName = "PBIRS Audit Dashboard",
            };

            if (string.Equals(settings.AuthMode, "windows", StringComparison.OrdinalIgnoreCase))
            {
                b.IntegratedSecurity = true;
            }
            else
            {
                b.UserID = settings.Username;
                b.Password = settings.Password ?? "";
            }

            return b.ConnectionString;
        }

        public void Save(ConnectionSettings settings)
        {
            lock (_lock)
            {
                Directory.CreateDirectory(Path.GetDirectoryName(_filePath)!);
                File.WriteAllText(_filePath, JsonSerializer.Serialize(settings, JsonOptions));
                _current = settings;
            }
        }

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
