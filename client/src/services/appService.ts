import api from './api';

export interface AppInfo {
    appName: string;
    version: string;
    reportServer: {
        configured: boolean;
        host?: string;
        database?: string;
    };
}

export async function getAppInfo(): Promise<AppInfo | null> {
    try {
        return (await api.get<AppInfo>('/api/app/info')).data;
    } catch {
        return null;
    }
}
