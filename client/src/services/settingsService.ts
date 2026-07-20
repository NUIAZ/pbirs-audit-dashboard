import api from './api';

export interface ConnectionSettingsDto {
    server: string;
    database: string;
    authMode: 'sql' | 'windows';
    username: string;
    trustServerCertificate: boolean;
    hasPassword: boolean;
    isConfigured: boolean;
    source?: 'file' | 'environment' | null;
}

export interface ConnectionSettingsUpdate {
    server: string;
    database: string;
    authMode: 'sql' | 'windows';
    username: string;
    /** Empty/undefined = keep the stored password. */
    password?: string;
    trustServerCertificate: boolean;
}

export interface TestConnectionResult {
    ok: boolean;
    message: string;
}

export async function getSettings(): Promise<ConnectionSettingsDto> {
    return (await api.get<ConnectionSettingsDto>('/api/settings')).data;
}

export async function saveSettings(update: ConnectionSettingsUpdate): Promise<ConnectionSettingsDto> {
    return (await api.put<ConnectionSettingsDto>('/api/settings', update)).data;
}

export async function testConnection(update: ConnectionSettingsUpdate): Promise<TestConnectionResult> {
    try {
        return (await api.post<TestConnectionResult>('/api/settings/test', update)).data;
    } catch (e: unknown) {
        const message = (e as { response?: { data?: { message?: string } } })?.response?.data?.message
            ?? 'Could not reach the server to run the test.';
        return { ok: false, message };
    }
}
