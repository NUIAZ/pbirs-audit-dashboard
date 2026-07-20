namespace PbirsAudit.Server.Models
{
    /// <summary>
    /// Connection details for the PBIRS ReportServer catalog database, entered on the
    /// Settings page and persisted to App_Data/connection.json (gitignored). This is the
    /// server-side, full-fidelity shape — it includes the password, so instances of this
    /// class are never serialized to API responses (see <see cref="ConnectionSettingsDto"/>
    /// for the client-safe projection).
    /// </summary>
    public class ConnectionSettings
    {
        /// <summary>SQL Server host or host\instance (e.g. "MYPBISERVER" or "MYPBISERVER\PBIRS").</summary>
        public string Server { get; set; } = "";

        /// <summary>Database name; "ReportServer" is the PBIRS default catalog database name.</summary>
        public string Database { get; set; } = "ReportServer";

        /// <summary>"sql" (SQL login) or "windows" (integrated security).</summary>
        public string AuthMode { get; set; } = "sql";

        /// <summary>SQL login name; only meaningful when <see cref="AuthMode"/> is "sql".</summary>
        public string Username { get; set; } = "";

        /// <summary>
        /// SQL login password; only meaningful when <see cref="AuthMode"/> is "sql".
        /// Stored in the connection.json file but never sent back to the browser.
        /// </summary>
        public string? Password { get; set; }

        /// <summary>Accept the server's certificate without CA validation (common for internal servers).</summary>
        public bool TrustServerCertificate { get; set; } = true;
    }

    /// <summary>
    /// Settings as sent to the client — never includes the password itself. There is
    /// deliberately no Password property on this type at all, so a serializer can't leak
    /// the secret by accident; the client only learns whether one exists via
    /// <see cref="HasPassword"/>.
    /// </summary>
    public class ConnectionSettingsDto
    {
        /// <summary>SQL Server host or host\instance the dashboard is pointed at.</summary>
        public string Server { get; set; } = "";
        /// <summary>Database name; defaults to the standard PBIRS "ReportServer".</summary>
        public string Database { get; set; } = "ReportServer";
        /// <summary>"sql" or "windows" — mirrors <see cref="ConnectionSettings.AuthMode"/>.</summary>
        public string AuthMode { get; set; } = "sql";
        /// <summary>SQL login name (safe to display; the password is what stays server-side).</summary>
        public string Username { get; set; } = "";
        /// <summary>Whether TLS validation is relaxed via TrustServerCertificate.</summary>
        public bool TrustServerCertificate { get; set; } = true;
        /// <summary>True when a password is stored server-side; lets the UI say "saved" without revealing it.</summary>
        public bool HasPassword { get; set; }
        /// <summary>True when any usable connection exists (saved file or environment variable).</summary>
        public bool IsConfigured { get; set; }
        /// <summary>"file" (saved via Settings page), "environment" (appsettings/env var), or null.</summary>
        public string? Source { get; set; }
    }

    /// <summary>
    /// Settings update from the client (PUT/POST body on the Settings endpoints).
    /// A null/empty Password means "keep the stored one" — necessary because the client
    /// never receives the current password and so cannot round-trip it.
    /// </summary>
    public class ConnectionSettingsUpdate
    {
        /// <summary>SQL Server host or host\instance; required.</summary>
        public string Server { get; set; } = "";
        /// <summary>Database name; required (defaults to "ReportServer" in the form).</summary>
        public string Database { get; set; } = "ReportServer";
        /// <summary>Must be "sql" or "windows"; anything else fails validation.</summary>
        public string AuthMode { get; set; } = "sql";
        /// <summary>SQL login name; required when <see cref="AuthMode"/> is "sql".</summary>
        public string Username { get; set; } = "";
        /// <summary>New password, or null/empty to keep the currently stored one.</summary>
        public string? Password { get; set; }
        /// <summary>Whether to skip CA validation of the server certificate.</summary>
        public bool TrustServerCertificate { get; set; } = true;
    }

    /// <summary>
    /// Outcome of a "test connection" attempt. Returned with HTTP 200 in both the success
    /// and failure cases — the flag, not the status code, tells the UI what happened.
    /// </summary>
    public class TestConnectionResult
    {
        /// <summary>True when the probe queries against ExecutionLog3 and Catalog succeeded.</summary>
        public bool Ok { get; set; }
        /// <summary>Human-readable detail: row counts on success, the error text on failure.</summary>
        public string Message { get; set; } = "";
    }
}
