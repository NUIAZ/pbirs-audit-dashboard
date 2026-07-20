using PbirsAudit.Server.Models;

namespace PbirsAudit.Server.Services
{
    public interface IConnectionSettingsService
    {
        /// <summary>Settings saved via the Settings page, or null if none saved yet.</summary>
        ConnectionSettings? Current { get; }

        /// <summary>True when a usable connection exists (saved settings or environment config).</summary>
        bool IsConfigured { get; }

        /// <summary>"file", "environment", or null.</summary>
        string? Source { get; }

        /// <summary>The active connection string, or null when not configured.</summary>
        string? GetConnectionString();

        string BuildConnectionString(ConnectionSettings settings);

        void Save(ConnectionSettings settings);
    }
}
