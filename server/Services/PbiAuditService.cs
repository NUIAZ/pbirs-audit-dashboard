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
    /// </summary>
    public class PbiAuditService : IPbiAuditService
    {
        private readonly IConnectionSettingsService _settings;

        // Last path segment (the item's name) — fallback when the item no longer exists in dbo.Catalog.
        private const string PathNameSql =
            "REVERSE(LEFT(REVERSE(e.ItemPath), CHARINDEX('/', REVERSE(e.ItemPath) + '/') - 1))";

        public PbiAuditService(IConnectionSettingsService settings)
        {
            _settings = settings;
        }

        private string ConnectionString()
        {
            return _settings.GetConnectionString()
                ?? throw new InvalidOperationException("The report server connection is not configured. Open Settings to set it up.");
        }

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

        public async Task<List<RefreshEventItem>> GetRefreshEventsAsync(int days, bool failedOnly, int top = 0)
        {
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
