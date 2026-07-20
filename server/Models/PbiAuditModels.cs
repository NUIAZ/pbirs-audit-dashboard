namespace PbirsAudit.Server.Models
{
    // These POCOs are the JSON shapes returned by the api/pbiserver endpoints. They are
    // populated by DbHelper's reflection mapper, so each property name matches (modulo
    // case and underscores) a column alias in the corresponding query in PbiAuditService.
    // Nullable properties correspond to columns that can be NULL in the result set —
    // DbHelper leaves them null rather than guessing a default.

    /// <summary>
    /// Per-report adoption (opens) from the PBIRS ExecutionLog3 view. One row per report,
    /// aggregated over the requested look-back window. An "open" here is an interactive
    /// report view (RequestType='Interactive' + ItemAction='ConceptualSchema' in the log),
    /// so the numbers reflect real user activity, not scheduled/background work.
    /// </summary>
    public class ReportAdoptionItem
    {
        /// <summary>Display name from dbo.Catalog, or the last path segment if the item was deleted.</summary>
        public string? ReportName { get; set; }
        /// <summary>Full catalog path (e.g. "/Finance/Weekly Sales") — the stable key used for drill-downs.</summary>
        public string? ItemPath { get; set; }
        /// <summary>Total interactive opens within the window.</summary>
        public int ReportOpens { get; set; }
        /// <summary>Count of distinct UserName values that opened the report in the window.</summary>
        public int UniqueUsers { get; set; }
        /// <summary>Earliest open in the window (MIN(TimeStart)).</summary>
        public DateTime? FirstOpen { get; set; }
        /// <summary>Most recent open in the window (MAX(TimeStart)).</summary>
        public DateTime? LastOpen { get; set; }
    }

    /// <summary>
    /// Report opens bucketed by calendar day (CAST(TimeStart AS date)), across all
    /// reports. Feeds the opens-over-time trend chart. Days with zero opens produce no
    /// row, so the client should treat missing days as zero.
    /// </summary>
    public class OpensPerDayItem
    {
        /// <summary>The calendar day (date only; time component is midnight).</summary>
        public DateTime Day { get; set; }
        /// <summary>Total interactive report opens on that day.</summary>
        public int Opens { get; set; }
    }

    /// <summary>
    /// Per-user opens for a single report — the drill-down behind a row in the adoption
    /// table. UserName comes straight from ExecutionLog3 and is typically a
    /// DOMAIN\username value.
    /// </summary>
    public class ReportAdoptionUserItem
    {
        /// <summary>The account that opened the report, as recorded in the execution log.</summary>
        public string? UserName { get; set; }
        /// <summary>How many times this user opened the report within the window.</summary>
        public int OpensByUser { get; set; }
        /// <summary>This user's earliest open in the window.</summary>
        public DateTime? FirstOpenByUser { get; set; }
        /// <summary>This user's most recent open in the window.</summary>
        public DateTime? LastOpenByUser { get; set; }
    }

    /// <summary>
    /// A single dataset refresh event (one ExecutionLog3 row with ItemAction='DataRefresh').
    /// Covers both scheduled refreshes and on-demand "Refresh Now" runs.
    /// </summary>
    public class RefreshEventItem
    {
        /// <summary>Display name from dbo.Catalog, or the last path segment if the item was deleted.</summary>
        public string? ReportName { get; set; }
        /// <summary>Full catalog path of the refreshed item.</summary>
        public string? ItemPath { get; set; }
        /// <summary>
        /// The UserName on the log row. Scheduled refreshes run under the report server's
        /// service account; a personal account here usually indicates a manual refresh.
        /// </summary>
        public string? TriggeredBy { get; set; }
        /// <summary>When the refresh started (ExecutionLog3.TimeStart).</summary>
        public DateTime? RefreshStart { get; set; }
        /// <summary>When the refresh finished (ExecutionLog3.TimeEnd).</summary>
        public DateTime? RefreshEnd { get; set; }
        /// <summary>Wall-clock duration, computed as DATEDIFF(SECOND, TimeStart, TimeEnd).</summary>
        public int? DurationSeconds { get; set; }
        /// <summary>Outcome code from the log — 'rsSuccess' on success, an rs* error code otherwise.</summary>
        public string? Status { get; set; }
        /// <summary>ExecutionLog3.Source — how the execution was initiated (e.g. Live, Session, Cache).</summary>
        public string? Source { get; set; }
    }

    /// <summary>
    /// Per-report refresh summary: all of a report's DataRefresh events in the window
    /// rolled up into counts, a success/failure split, and an average duration.
    /// </summary>
    public class RefreshSummaryItem
    {
        /// <summary>Display name from dbo.Catalog, or the last path segment if the item was deleted.</summary>
        public string? ReportName { get; set; }
        /// <summary>Full catalog path of the item.</summary>
        public string? ItemPath { get; set; }
        /// <summary>Total refresh events for this item within the window.</summary>
        public int RefreshCount { get; set; }
        /// <summary>Earliest refresh start time in the window.</summary>
        public DateTime? FirstRefresh { get; set; }
        /// <summary>Most recent refresh start time in the window.</summary>
        public DateTime? LastRefresh { get; set; }
        /// <summary>Average refresh duration in whole seconds (AVG of DATEDIFF results).</summary>
        public int? AvgDurationSec { get; set; }
        /// <summary>Number of refreshes whose Status was 'rsSuccess'.</summary>
        public int SuccessCount { get; set; }
        /// <summary>Number of refreshes with any Status other than 'rsSuccess'.</summary>
        public int FailedCount { get; set; }
    }
}
