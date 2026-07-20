import api from './api';

export interface ReportAdoptionItem {
    reportName?: string;
    itemPath?: string;
    reportOpens: number;
    uniqueUsers: number;
    firstOpen?: string;
    lastOpen?: string;
}

export interface ReportAdoptionUserItem {
    userName?: string;
    opensByUser: number;
    firstOpenByUser?: string;
    lastOpenByUser?: string;
}

export interface OpensPerDayItem {
    day: string;
    opens: number;
}

export interface RefreshEventItem {
    reportName?: string;
    itemPath?: string;
    triggeredBy?: string;
    refreshStart?: string;
    refreshEnd?: string;
    durationSeconds?: number;
    status?: string;
    source?: string;
}

export interface RefreshSummaryItem {
    reportName?: string;
    itemPath?: string;
    refreshCount: number;
    firstRefresh?: string;
    lastRefresh?: string;
    avgDurationSec?: number;
    successCount: number;
    failedCount: number;
}

export async function getAdoption(days = 90): Promise<ReportAdoptionItem[]> {
    try { return (await api.get<ReportAdoptionItem[]>('/api/pbiserver/adoption', { params: { days } })).data; }
    catch { return []; }
}

export async function getOpensPerDay(days = 90): Promise<OpensPerDayItem[]> {
    try { return (await api.get<OpensPerDayItem[]>('/api/pbiserver/adoption/daily', { params: { days } })).data; }
    catch { return []; }
}

export async function getAdoptionUsers(itemPath: string, days = 90): Promise<ReportAdoptionUserItem[]> {
    try { return (await api.get<ReportAdoptionUserItem[]>('/api/pbiserver/adoption/users', { params: { itemPath, days } })).data; }
    catch { return []; }
}

export async function getRefreshEvents(days = 90, failedOnly = false, top = 0): Promise<RefreshEventItem[]> {
    try { return (await api.get<RefreshEventItem[]>('/api/pbiserver/refresh', { params: { days, failedOnly, top } })).data; }
    catch { return []; }
}

export async function getRefreshSummary(days = 90): Promise<RefreshSummaryItem[]> {
    try { return (await api.get<RefreshSummaryItem[]>('/api/pbiserver/refresh/summary', { params: { days } })).data; }
    catch { return []; }
}
