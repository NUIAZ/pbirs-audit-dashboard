/*
 * api.ts — Shared axios instance used by every service module
 * (appService, pbiServerService, settingsService).
 *
 * All requests are made with *relative* URLs (e.g. GET /api/app/info), so no
 * base URL or environment variable is needed:
 *
 *   - In development, the Vite dev server (http://localhost:5173) proxies any
 *     request starting with /api to the ASP.NET Core backend on
 *     http://localhost:5210 (see the `server.proxy` entry in vite.config.ts).
 *     This keeps the browser on a single origin, so there is no CORS setup.
 *
 *   - In production, the backend serves the built client bundle itself, so
 *     /api requests naturally hit the same host — again, same origin.
 *
 * Centralizing the instance here means cross-cutting defaults (JSON content
 * type, request timeout, and any future interceptors for auth or logging)
 * only need to be configured in one place.
 */
import axios from 'axios';

// Same-origin API. In development the Vite dev server proxies /api to the .NET backend.
const api = axios.create({
    headers: { 'Content-Type': 'application/json' },
    // 60s ceiling: audit queries against large ExecutionLog tables can be
    // slow, but a hung request should still fail rather than spin forever.
    timeout: 60000,
});

export default api;
