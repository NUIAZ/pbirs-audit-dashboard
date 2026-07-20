using PbirsAudit.Server.Models;

namespace PbirsAudit.Server.Services
{
    /// <summary>
    /// Abstraction over where the report server connection comes from and how it is
    /// stored. The concrete implementation (<see cref="ConnectionSettingsService"/>)
    /// persists Settings-page entries to App_Data/connection.json and falls back to the
    /// ReportServerDatabase:Connection configuration value (the
    /// ReportServerDatabase__Connection environment variable) when no file exists.
    /// Registered as a singleton so all controllers/services share one view of the state.
    /// </summary>
    public interface IConnectionSettingsService
    {
        /// <summary>Settings saved via the Settings page, or null if none saved yet.</summary>
        ConnectionSettings? Current { get; }

        /// <summary>True when a usable connection exists (saved settings or environment config).</summary>
        bool IsConfigured { get; }

        /// <summary>Which source is active: "file", "environment", or null when unconfigured.</summary>
        string? Source { get; }

        /// <summary>The active connection string (file-backed settings win over environment), or null when not configured.</summary>
        string? GetConnectionString();

        /// <summary>
        /// Builds a SQL Server connection string from arbitrary settings without saving
        /// them — used by the Settings "test connection" flow to probe candidate values.
        /// </summary>
        /// <param name="settings">The settings to encode.</param>
        /// <returns>A complete connection string ready for SqlConnection.</returns>
        string BuildConnectionString(ConnectionSettings settings);

        /// <summary>Persists the settings to disk and makes them the active configuration.</summary>
        /// <param name="settings">Full settings including the password.</param>
        void Save(ConnectionSettings settings);
    }
}
