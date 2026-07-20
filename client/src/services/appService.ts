/*
 * appService.ts — Client for the backend's /api/app endpoints.
 *
 * Currently exposes a single call, getAppInfo(), which returns app metadata
 * plus a summary of the configured report server connection. It is consumed
 * in several places:
 *
 *   - Sidebar.tsx        → shows the app version at the bottom of the sidebar.
 *   - PbiInsights.tsx,
 *     ReportAdoption.tsx,
 *     RefreshHistory.tsx → feed reportServer.configured / .host into the
 *                          <ServerBadge> shown in each page header, so users
 *                          can see at a glance which server the data comes
 *                          from (or that none is configured yet).
 */
import api from './api';

/**
 * Metadata returned by GET /api/app/info.
 */
export interface AppInfo {
    /** Display name of the application (server-configured). */
    appName: string;
    /** Semantic version of the backend build, e.g. "1.2.0". */
    version: string;
    /**
     * Connection summary for the Power BI Report Server catalog database.
     * Intentionally excludes credentials — only enough to label the UI.
     */
    reportServer: {
        /** False until a connection has been saved via the Settings page. */
        configured: boolean;
        /** SQL Server host name, present only when configured. */
        host?: string;
        /** Catalog database name, present only when configured. */
        database?: string;
    };
}

/**
 * Fetches app metadata and connection status from GET /api/app/info.
 *
 * Errors are swallowed and null is returned instead, because every caller
 * treats this as optional decoration (version label, server badge): if the
 * backend is unreachable the UI simply omits those details rather than
 * crashing or showing an error.
 */
export async function getAppInfo(): Promise<AppInfo | null> {
    try {
        return (await api.get<AppInfo>('/api/app/info')).data;
    } catch {
        return null;
    }
}
