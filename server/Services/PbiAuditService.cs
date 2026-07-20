using Microsoft.Data.SqlClient;
using PbirsAudit.Server.Helpers;
using PbirsAudit.Server.Models;

namespace PbirsAudit.Server.Services
{
    /// <summary>
    /// Queries the PBIRS ReportServer catalog database for report adoption (opens) and dataset
    /// refresh history. Read-only, and uses only standard PBIRS objects:
    ///   - dbo.ExecutionLog3 — the built-in execution log view. A Power BI report open logs
    ///     RequestType='Interactive' + ItemAction='ConceptualSchema'; a dataset refresh logs
    ///     ItemAction='DataRefresh'.
    ///   - dbo.Catalog — item names/paths (joined for display names).
    /// Note: ExecutionLog3 retention is controlled by the server's ExecutionLogDaysKept
    /// setting (default 60 days), which bounds how far back these queries can see.
    ///
    /// Key ExecutionLog3 columns used throughout:
    ///   TimeStart / TimeEnd — when the logged operation began/finished (server local time);
    ///     TimeStart drives all date-window filtering and DATEDIFF gives durations.
    ///   Status — outcome code; 'rsSuccess' means success, anything else is a failure code.
    ///   UserName — the account that performed the action (DOMAIN\user, or the service
    ///     account for scheduled work).
    ///   ItemPath — the catalog path of the report/dataset, joinable to dbo.Catalog.Path.
    ///
    /// All user-influenced values (day windows, item paths) are passed as SqlParameters,
    /// never concatenated into the SQL text, so the queries are SQL-injection safe.
    /// </summary>
    public class PbiAuditService : IPbiAuditService
    {
        /// <summary>Supplies the active connection string (Settings-page file or environment fallback).</summary>
        private readonly IConnectionSettingsService _settings;

        // Last path segment (the item's name) — fallback when the item no longer exists in dbo.Catalog.
        // T-SQL has no "substring after last '/'" built-in, so this reverses the path, cuts at the
        // first '/' (which was the last one), and reverses back. Appending '/' before CHARINDEX
        // guarantees a match even for paths with no slash at all.
        private const string PathNameSql =
            "REVERSE(LEFT(REVERSE(e.ItemPath), CHARINDEX('/', REVERSE(e.ItemPath) + '/') - 1))";

        /// <summary>Constructor; the settings service is injected by the DI container.</summary>
        /// <param name="settings">Source of the active database connection string.</param>
        public PbiAuditService(IConnectionSettingsService settings)
        {
            _settings = settings;
        }

        /// <summary>
        /// Resolves the connection string at query time (so a settings change takes effect
        /// immediately, without restart). Throws InvalidOperationException when nothing is
        /// configured — the controller maps exactly this exception type to HTTP 503 so the
        /// UI can direct the user to the Settings page.
        /// </summary>
        private string ConnectionString()
        {
            return _settings.GetConnectionString()
                ?? throw new InvalidOperationException("The report server connection is not configured. Open Settings to set it up.");
        }

        /// <summary>
        /// Per-report adoption over the window: one row per distinct ItemPath with total
        /// opens, distinct-user count, and first/last open times.
        /// </summary>
        /// <param name="days">Look-back window in days (already clamped by the controller).</param>
        // Query notes:
        // - RequestType='Interactive' + ItemAction='ConceptualSchema' isolates genuine
        //   user report opens. Rendering a Power BI report first fetches the dataset's
        //   conceptual schema exactly once per open, so counting those rows counts opens
        //   without double-counting the report's other per-visual log entries; the
        //   'Interactive' filter excludes background/scheduled activity.
        // - LEFT JOIN to dbo.Catalog (not INNER) keeps history for reports that have since
        //   been deleted; COALESCE falls back to the path's last segment for their names.
        // - @Days is a SqlParameter, so the window can't be used for SQL injection.
        public async Task<List<ReportAdoptionItem>> GetAdoptionAsync(int days)
        {
            var sql = $@"
                SELECT COALESCE(c.Name, {PathNameSql}) AS ReportName, e.ItemPath,
                       COUNT(*) AS ReportOpens,
                       COUNT(DISTINCT e.UserName) AS UniqueUsers,
                       MIN(e.TimeStart) AS FirstOpen,
                       MAX(e.TimeStart) AS LastOpen
                FROM dbo.ExecutionLog3 e
                LEFT JOIN dbo.Catalog c ON c.Path = e.ItemPath
                WHERE e.RequestType = 'Interactive'
                  AND e.ItemAction  = 'ConceptualSchema'
                  AND e.TimeStart  >= DATEADD(DAY, -@Days, GETDATE())
                GROUP BY e.ItemPath, c.Name
                ORDER BY ReportOpens DESC";
            return await DbHelper.QueryAsync<ReportAdoptionItem>(ConnectionString(), sql,
                cmd => cmd.Parameters.AddWithValue("@Days", days));
        }

        /// <summary>
        /// Report opens per calendar day across all reports — the data behind the
        /// opens-over-time chart. Uses the same "report open" definition as
        /// <see cref="GetAdoptionAsync"/>; CAST(TimeStart AS date) buckets by day.
        /// Days with zero opens simply have no row.
        /// </summary>
        /// <param name="days">Look-back window in days (already clamped by the controller).</param>
        public async Task<List<OpensPerDayItem>> GetOpensPerDayAsync(int days)
        {
            var sql = @"
                SELECT CAST(TimeStart AS date) AS Day, COUNT(*) AS Opens
                FROM dbo.ExecutionLog3
                WHERE RequestType = 'Interactive'
                  AND ItemAction  = 'ConceptualSchema'
                  AND TimeStart  >= DATEADD(DAY, -@Days, GETDATE())
                GROUP BY CAST(TimeStart AS date)
                ORDER BY Day";
            return await DbHelper.QueryAsync<OpensPerDayItem>(ConnectionString(), sql,
                cmd => cmd.Parameters.AddWithValue("@Days", days));
        }

        /// <summary>
        /// Who opened one specific report, and how often — the drill-down for a row in the
        /// adoption table. The report is identified by its exact catalog path.
        /// </summary>
        /// <param name="itemPath">Catalog path of the report (matched exactly against ExecutionLog3.ItemPath).</param>
        /// <param name="days">Look-back window in days (already clamped by the controller).</param>
        // @ItemPath is bound as a SqlParameter — important here because this is the one
        // query whose filter value is a free-form string straight from the client; as a
        // parameter it is data, never executable SQL.
        public async Task<List<ReportAdoptionUserItem>> GetAdoptionUsersAsync(string itemPath, int days)
        {
            var sql = @"
                SELECT UserName,
                       COUNT(*) AS OpensByUser,
                       MIN(TimeStart) AS FirstOpenByUser,
                       MAX(TimeStart) AS LastOpenByUser
                FROM dbo.ExecutionLog3
                WHERE RequestType = 'Interactive'
                  AND ItemAction  = 'ConceptualSchema'
                  AND ItemPath = @ItemPath
                  AND TimeStart  >= DATEADD(DAY, -@Days, GETDATE())
                GROUP BY UserName
                ORDER BY OpensByUser DESC";
            return await DbHelper.QueryAsync<ReportAdoptionUserItem>(ConnectionString(), sql, cmd =>
            {
                cmd.Parameters.AddWithValue("@ItemPath", itemPath);
                cmd.Parameters.AddWithValue("@Days", days);
            });
        }

        /// <summary>
        /// Individual dataset refresh events (ItemAction='DataRefresh'), newest first.
        /// Duration is computed as DATEDIFF(SECOND, TimeStart, TimeEnd); UserName is
        /// surfaced as TriggeredBy (the service account for scheduled refreshes, a person
        /// for manual ones).
        /// </summary>
        /// <param name="days">Look-back window in days (already clamped by the controller).</param>
        /// <param name="failedOnly">When true, restrict to rows whose Status is not 'rsSuccess'.</param>
        /// <param name="top">Cap on the number of (most recent) rows; 0 means no cap.</param>
        public async Task<List<RefreshEventItem>> GetRefreshEventsAsync(int days, bool failedOnly, int top = 0)
        {
            // These two fragments are interpolated into the SQL, but neither can carry an
            // injection: failedClause is one of two fixed literals chosen by a bool, and
            // topClause embeds a strongly-typed int (TOP itself can't take a parameter in
            // this position without a subquery). Everything string-valued goes through
            // SqlParameters as usual.
            var failedClause = failedOnly ? "AND e.Status <> 'rsSuccess'" : "";
            var topClause = top > 0 ? $"TOP ({top}) " : "";   // most recent N (ordered by TimeStart DESC)
            var sql = $@"
                SELECT {topClause}COALESCE(c.Name, {PathNameSql}) AS ReportName, e.ItemPath,
                       e.UserName AS TriggeredBy,
                       e.TimeStart AS RefreshStart, e.TimeEnd AS RefreshEnd,
                       DATEDIFF(SECOND, e.TimeStart, e.TimeEnd) AS DurationSeconds,
                       e.Status, e.Source
                FROM dbo.ExecutionLog3 e
                LEFT JOIN dbo.Catalog c ON c.Path = e.ItemPath
                WHERE e.ItemAction = 'DataRefresh'
                  {failedClause}
                  AND e.TimeStart >= DATEADD(DAY, -@Days, GETDATE())
                ORDER BY e.TimeStart DESC";
            return await DbHelper.QueryAsync<RefreshEventItem>(ConnectionString(), sql,
                cmd => cmd.Parameters.AddWithValue("@Days", days));
        }

        /// <summary>
        /// Refresh history rolled up per report: total refreshes, first/last refresh
        /// times, average duration, and a success/failure split. The two SUM(CASE ...)
        /// expressions partition every event on Status = 'rsSuccess' vs anything else, so
        /// SuccessCount + FailedCount always equals RefreshCount. Ordered by most recently
        /// refreshed so active datasets surface first.
        /// </summary>
        /// <param name="days">Look-back window in days (already clamped by the controller).</param>
        public async Task<List<RefreshSummaryItem>> GetRefreshSummaryAsync(int days)
        {
            var sql = $@"
                SELECT COALESCE(c.Name, {PathNameSql}) AS ReportName, e.ItemPath,
                       COUNT(*) AS RefreshCount,
                       MIN(e.TimeStart) AS FirstRefresh,
                       MAX(e.TimeStart) AS LastRefresh,
                       AVG(DATEDIFF(SECOND, e.TimeStart, e.TimeEnd)) AS AvgDurationSec,
                       SUM(CASE WHEN e.Status =  'rsSuccess' THEN 1 ELSE 0 END) AS SuccessCount,
                       SUM(CASE WHEN e.Status <> 'rsSuccess' THEN 1 ELSE 0 END) AS FailedCount
                FROM dbo.ExecutionLog3 e
                LEFT JOIN dbo.Catalog c ON c.Path = e.ItemPath
                WHERE e.ItemAction = 'DataRefresh'
                  AND e.TimeStart >= DATEADD(DAY, -@Days, GETDATE())
                GROUP BY e.ItemPath, c.Name
                ORDER BY LastRefresh DESC";
            return await DbHelper.QueryAsync<RefreshSummaryItem>(ConnectionString(), sql,
                cmd => cmd.Parameters.AddWithValue("@Days", days));
        }
    }
}
