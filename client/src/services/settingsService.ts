/*
 * settingsService.ts — Client for the /api/settings endpoints, used only by
 * the Settings page (Components/Settings/Settings.tsx).
 *
 * These endpoints manage the SQL Server connection the backend uses to read
 * the Power BI Report Server catalog database:
 *
 *   GET  /api/settings       → current settings (password never included,
 *                              only a hasPassword flag).
 *   PUT  /api/settings       → persist new settings.
 *   POST /api/settings/test  → try to open a connection with the supplied
 *                              settings without saving them.
 *
 * Unlike pbiServerService, getSettings/saveSettings do NOT swallow errors —
 * the Settings page wants failures to reach its own error handling so it can
 * show a toast. Only testConnection normalizes failures, because "the test
 * failed" is a normal result the page displays inline, not an exception.
 */
import api from './api';

/**
 * Connection settings as returned by the server. This is a read model: it
 * deliberately never contains the password itself, only `hasPassword`.
 */
export interface ConnectionSettingsDto {
    /** SQL Server host (optionally with instance/port). */
    server: string;
    /** Report Server catalog database name (typically "ReportServer"). */
    database: string;
    /** 'sql' = SQL login with username/password; 'windows' = integrated auth (username/password unused). */
    authMode: 'sql' | 'windows';
    /** SQL login name; only meaningful when authMode is 'sql'. */
    username: string;
    /** Whether to skip TLS certificate validation (common for servers with self-signed certs). */
    trustServerCertificate: boolean;
    /** True when a password is stored server-side. The password itself is never sent to the client. */
    hasPassword: boolean;
    /** True once a usable connection has been saved; drives the "Not configured" badge elsewhere in the UI. */
    isConfigured: boolean;
    /** Where the active settings came from: a settings file, environment variables, or null when unconfigured. */
    source?: 'file' | 'environment' | null;
}

/**
 * Payload sent when saving or testing settings. Mirrors ConnectionSettingsDto
 * but is a write model, so it carries the password (optionally).
 */
export interface ConnectionSettingsUpdate {
    server: string;
    database: string;
    authMode: 'sql' | 'windows';
    username: string;
    /** Empty/undefined = keep the stored password. */
    password?: string;
    trustServerCertificate: boolean;
}

/** Outcome of a connection test: success flag plus a human-readable message. */
export interface TestConnectionResult {
    ok: boolean;
    /** Either a success confirmation or the underlying connection error text. */
    message: string;
}

/**
 * GET /api/settings — loads the currently stored connection settings.
 * Throws on network/server errors (the Settings page handles them).
 */
export async function getSettings(): Promise<ConnectionSettingsDto> {
    return (await api.get<ConnectionSettingsDto>('/api/settings')).data;
}

/**
 * PUT /api/settings — persists new connection settings and returns the
 * updated read model. Leave `password` empty to keep the existing stored
 * password. Throws on network/server errors.
 */
export async function saveSettings(update: ConnectionSettingsUpdate): Promise<ConnectionSettingsDto> {
    return (await api.put<ConnectionSettingsDto>('/api/settings', update)).data;
}

/**
 * POST /api/settings/test — attempts a real database connection with the
 * given settings, without saving anything.
 *
 * Never throws: transport/HTTP errors are converted into an
 * `{ ok: false, message }` result so the Settings page can always render the
 * outcome inline. When the backend responded with a structured error body,
 * its message is used; otherwise a generic "could not reach the server"
 * fallback is shown.
 */
export async function testConnection(update: ConnectionSettingsUpdate): Promise<TestConnectionResult> {
    try {
        return (await api.post<TestConnectionResult>('/api/settings/test', update)).data;
    } catch (e: unknown) {
        // Prefer the server's own error message when one exists in the
        // response body; fall back to a generic transport-failure message.
        const message = (e as { response?: { data?: { message?: string } } })?.response?.data?.message
            ?? 'Could not reach the server to run the test.';
        return { ok: false, message };
    }
}
