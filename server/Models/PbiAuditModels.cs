namespace PbirsAudit.Server.Models
{
    /// <summary>Per-report adoption (opens) from the PBIRS ExecutionLog3 view.</summary>
    public class ReportAdoptionItem
    {
        public string? ReportName { get; set; }
        public string? ItemPath { get; set; }
        public int ReportOpens { get; set; }
        public int UniqueUsers { get; set; }
        public DateTime? FirstOpen { get; set; }
        public DateTime? LastOpen { get; set; }
    }

    /// <summary>Report opens bucketed by calendar day.</summary>
    public class OpensPerDayItem
    {
        public DateTime Day { get; set; }
        public int Opens { get; set; }
    }

    /// <summary>Per-user opens for a single report.</summary>
    public class ReportAdoptionUserItem
    {
        public string? UserName { get; set; }
        public int OpensByUser { get; set; }
        public DateTime? FirstOpenByUser { get; set; }
        public DateTime? LastOpenByUser { get; set; }
    }

    /// <summary>A single dataset refresh event.</summary>
    public class RefreshEventItem
    {
        public string? ReportName { get; set; }
        public string? ItemPath { get; set; }
        public string? TriggeredBy { get; set; }
        public DateTime? RefreshStart { get; set; }
        public DateTime? RefreshEnd { get; set; }
        public int? DurationSeconds { get; set; }
        public string? Status { get; set; }
        public string? Source { get; set; }
    }

    /// <summary>Per-report refresh summary.</summary>
    public class RefreshSummaryItem
    {
        public string? ReportName { get; set; }
        public string? ItemPath { get; set; }
        public int RefreshCount { get; set; }
        public DateTime? FirstRefresh { get; set; }
        public DateTime? LastRefresh { get; set; }
        public int? AvgDurationSec { get; set; }
        public int SuccessCount { get; set; }
        public int FailedCount { get; set; }
    }
}
