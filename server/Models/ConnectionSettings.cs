namespace PbirsAudit.Server.Models
{
    /// <summary>
    /// Connection details for the PBIRS ReportServer catalog database, entered on the
    /// Settings page and persisted to App_Data/connection.json (gitignored).
    /// </summary>
    public class ConnectionSettings
    {
        /// <summary>SQL Server host or host\instance (e.g. "MYPBISERVER" or "MYPBISERVER\PBIRS").</summary>
        public string Server { get; set; } = "";

        public string Database { get; set; } = "ReportServer";

        /// <summary>"sql" (SQL login) or "windows" (integrated security).</summary>
        public string AuthMode { get; set; } = "sql";

        public string Username { get; set; } = "";

        public string? Password { get; set; }

        /// <summary>Accept the server's certificate without CA validation (common for internal servers).</summary>
        public bool TrustServerCertificate { get; set; } = true;
    }

    /// <summary>Settings as sent to the client — never includes the password itself.</summary>
    public class ConnectionSettingsDto
    {
        public string Server { get; set; } = "";
        public string Database { get; set; } = "ReportServer";
        public string AuthMode { get; set; } = "sql";
        public string Username { get; set; } = "";
        public bool TrustServerCertificate { get; set; } = true;
        public bool HasPassword { get; set; }
        public bool IsConfigured { get; set; }
        /// <summary>"file" (saved via Settings page), "environment" (appsettings/env var), or null.</summary>
        public string? Source { get; set; }
    }

    /// <summary>Settings update from the client. A null/empty Password means "keep the stored one".</summary>
    public class ConnectionSettingsUpdate
    {
        public string Server { get; set; } = "";
        public string Database { get; set; } = "ReportServer";
        public string AuthMode { get; set; } = "sql";
        public string Username { get; set; } = "";
        public string? Password { get; set; }
        public bool TrustServerCertificate { get; set; } = true;
    }

    public class TestConnectionResult
    {
        public bool Ok { get; set; }
        public string Message { get; set; } = "";
    }
}
