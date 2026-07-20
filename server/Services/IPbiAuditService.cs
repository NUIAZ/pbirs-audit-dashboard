using PbirsAudit.Server.Models;

namespace PbirsAudit.Server.Services
{
    /// <summary>
    /// Read-only queries over the report server's audit data (the dbo.ExecutionLog3 view
    /// joined to dbo.Catalog). Every method takes a <c>days</c> look-back window and
    /// throws InvalidOperationException when no database connection has been configured —
    /// the controller maps that specific exception to HTTP 503.
    /// </summary>
    public interface IPbiAuditService
    {
        /// <summary>Per-report open counts, unique users, and first/last open over the window.</summary>
        /// <param name="days">Look-back window in days.</param>
        Task<List<ReportAdoptionItem>> GetAdoptionAsync(int days);

        /// <summary>Total report opens per calendar day, for the trend chart.</summary>
        /// <param name="days">Look-back window in days.</param>
        Task<List<OpensPerDayItem>> GetOpensPerDayAsync(int days);

        /// <summary>Per-user open counts for one report, identified by its catalog path.</summary>
        /// <param name="itemPath">Catalog path of the report (e.g. "/Finance/Weekly Sales").</param>
        /// <param name="days">Look-back window in days.</param>
        Task<List<ReportAdoptionUserItem>> GetAdoptionUsersAsync(string itemPath, int days);

        /// <summary>Individual dataset refresh events, newest first.</summary>
        /// <param name="days">Look-back window in days.</param>
        /// <param name="failedOnly">When true, only events whose Status is not 'rsSuccess'.</param>
        /// <param name="top">Cap on rows returned; 0 means unlimited.</param>
        Task<List<RefreshEventItem>> GetRefreshEventsAsync(int days, bool failedOnly, int top = 0);

        /// <summary>Refresh history aggregated per report: counts, success/failure split, average duration.</summary>
        /// <param name="days">Look-back window in days.</param>
        Task<List<RefreshSummaryItem>> GetRefreshSummaryAsync(int days);
    }
}
