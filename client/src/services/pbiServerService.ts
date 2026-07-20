/*
 * pbiServerService.ts — Client for the /api/pbiserver endpoints, which the
 * backend answers by querying the Power BI Report Server catalog database
 * (report-open activity comes from the ExecutionLog views; refresh activity
 * from the subscription/refresh history tables).
 *
 * Consumers:
 *   - PbiInsights.tsx    → getAdoption, getOpensPerDay, getRefreshEvents,
 *                          getRefreshSummary (overview KPIs and charts).
 *   - ReportAdoption.tsx → getAdoption for the main table, then
 *                          getAdoptionUsers for the per-report user drilldown.
 *   - RefreshHistory.tsx → getRefreshEvents and getRefreshSummary.
 *
 * Error-handling convention: every fetch function catches all errors and
 * returns an empty array. Pages therefore never need try/catch — a backend
 * outage or an unconfigured connection simply renders as an empty state
 * ("No data found") instead of crashing the page. The trade-off is that
 * pages cannot distinguish "no data" from "request failed"; the ServerBadge
 * (driven by appService.getAppInfo) is what surfaces the unconfigured case.
 *
 * Date convention: all date/time fields are ISO 8601 strings exactly as
 * serialized by the server; format them for display with
 * utils/formatters.formatDateTime.
 *
 * The `days` parameter on every function is a look-back window (e.g. 90 =
 * activity within the last 90 days), defaulting to 90.
 */
import api from './api';

/**
 * One row of the report adoption summary: how often a single report was
 * opened over the query window. Returned by getAdoption().
 */
export interface ReportAdoptionItem {
    /** Report display name; may be absent if the catalog row lacks one. */
    reportName?: string;
    /** Full catalog path, e.g. "/Sales/Regional Reports/My Report". Also the key passed to getAdoptionUsers(). */
    itemPath?: string;
    /** Total number of times the report was opened in the window. */
    reportOpens: number;
    /** Count of distinct users who opened it. */
    uniqueUsers: number;
    /** ISO date-time of the earliest open in the window. */
    firstOpen?: string;
    /** ISO date-time of the most recent open in the window. */
    lastOpen?: string;
}

/**
 * Per-user drilldown for a single report: who opened it and how often.
 * Returned by getAdoptionUsers().
 */
export interface ReportAdoptionUserItem {
    /** AD-style account name, e.g. "DOMAIN\\first.last" — prettify with formatters.formatUserName. */
    userName?: string;
    /** Number of times this user opened the report in the window. */
    opensByUser: number;
    /** ISO date-time of this user's first open. */
    firstOpenByUser?: string;
    /** ISO date-time of this user's most recent open. */
    lastOpenByUser?: string;
}

/**
 * One point of the daily activity series (used for the opens-over-time
 * chart on the Insights page). Returned by getOpensPerDay().
 */
export interface OpensPerDayItem {
    /** ISO date (one calendar day). */
    day: string;
    /** Total report opens across all reports on that day. */
    opens: number;
}

/**
 * A single data-refresh execution for a report. Returned by
 * getRefreshEvents().
 */
export interface RefreshEventItem {
    reportName?: string;
    /** Full catalog path of the refreshed report. */
    itemPath?: string;
    /** Who or what started the refresh (scheduled job, user, etc.). */
    triggeredBy?: string;
    /** ISO date-time the refresh started. */
    refreshStart?: string;
    /** ISO date-time the refresh finished (absent if still running/unknown). */
    refreshEnd?: string;
    /** Wall-clock duration in seconds, computed server-side. */
    durationSeconds?: number;
    /** Outcome text from the server, e.g. success or an error status. */
    status?: string;
    /** Origin of the event record on the server side. */
    source?: string;
}

/**
 * Aggregated refresh statistics for one report over the window.
 * Returned by getRefreshSummary().
 */
export interface RefreshSummaryItem {
    reportName?: string;
    itemPath?: string;
    /** Total refresh executions in the window. */
    refreshCount: number;
    /** ISO date-time of the earliest refresh in the window. */
    firstRefresh?: string;
    /** ISO date-time of the latest refresh in the window. */
    lastRefresh?: string;
    /** Mean refresh duration in seconds (absent when durations are unknown). */
    avgDurationSec?: number;
    /** How many of those refreshes succeeded. */
    successCount: number;
    /** How many failed — drives the failure highlighting in RefreshHistory. */
    failedCount: number;
}

/**
 * GET /api/pbiserver/adoption — per-report open counts for the last `days`
 * days. Returns [] on any error (see module note on error handling).
 */
export async function getAdoption(days = 90): Promise<ReportAdoptionItem[]> {
    try { return (await api.get<ReportAdoptionItem[]>('/api/pbiserver/adoption', { params: { days } })).data; }
    catch { return []; }
}

/**
 * GET /api/pbiserver/adoption/daily — total opens per calendar day, for the
 * activity trend chart. Returns [] on any error.
 */
export async function getOpensPerDay(days = 90): Promise<OpensPerDayItem[]> {
    try { return (await api.get<OpensPerDayItem[]>('/api/pbiserver/adoption/daily', { params: { days } })).data; }
    catch { return []; }
}

/**
 * GET /api/pbiserver/adoption/users — per-user open counts for one report,
 * identified by its full catalog `itemPath` (taken from a
 * ReportAdoptionItem). Returns [] on any error.
 */
export async function getAdoptionUsers(itemPath: string, days = 90): Promise<ReportAdoptionUserItem[]> {
    try { return (await api.get<ReportAdoptionUserItem[]>('/api/pbiserver/adoption/users', { params: { itemPath, days } })).data; }
    catch { return []; }
}

/**
 * GET /api/pbiserver/refresh — individual refresh executions.
 *
 * @param failedOnly When true, the server returns only failed refreshes.
 * @param top        Row limit; 0 means "no limit" (server returns everything
 *                   in the window).
 * Returns [] on any error.
 */
export async function getRefreshEvents(days = 90, failedOnly = false, top = 0): Promise<RefreshEventItem[]> {
    try { return (await api.get<RefreshEventItem[]>('/api/pbiserver/refresh', { params: { days, failedOnly, top } })).data; }
    catch { return []; }
}

/**
 * GET /api/pbiserver/refresh/summary — per-report refresh aggregates
 * (counts, success/failure split, average duration). Returns [] on any error.
 */
export async function getRefreshSummary(days = 90): Promise<RefreshSummaryItem[]> {
    try { return (await api.get<RefreshSummaryItem[]>('/api/pbiserver/refresh/summary', { params: { days } })).data; }
    catch { return []; }
}
