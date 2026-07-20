using PbirsAudit.Server.Models;

namespace PbirsAudit.Server.Services
{
    public interface IPbiAuditService
    {
        Task<List<ReportAdoptionItem>> GetAdoptionAsync(int days);
        Task<List<OpensPerDayItem>> GetOpensPerDayAsync(int days);
        Task<List<ReportAdoptionUserItem>> GetAdoptionUsersAsync(string itemPath, int days);
        Task<List<RefreshEventItem>> GetRefreshEventsAsync(int days, bool failedOnly, int top = 0);
        Task<List<RefreshSummaryItem>> GetRefreshSummaryAsync(int days);
    }
}
