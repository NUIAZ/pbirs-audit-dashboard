/*
 * brandingService.ts — API wrapper for the branding endpoints (custom company
 * logo + its header display size).
 *
 * Used by:
 *   - BrandingContext (fetches the current state once and after every save so
 *     the Header can react immediately)
 *   - The Settings page's Branding panel (saves uploads / size changes)
 *
 * Endpoints (see server/Controllers/BrandingController.cs):
 *   GET /api/branding       → { hasLogo, logoHeightPx, version }
 *   GET /api/branding/logo  → the raw image (referenced via logoUrl() below)
 *   PUT /api/branding       → save size and optionally a new/removed logo
 *
 * The image itself never travels through JSON on the way down — the header
 * just points an <img> at /api/branding/logo. Uploads go up as base64 inside
 * the PUT body (logos are small; the server caps them at 1 MB).
 */
import api from './api';

export interface BrandingDto {
    /** True when a custom logo is stored server-side; false = built-in default logo. */
    hasLogo: boolean;
    /** Header logo display height in CSS pixels (width scales with aspect ratio). */
    logoHeightPx: number;
    /** Save counter used to cache-bust the logo URL — changes on every save. */
    version: number;
}

export interface BrandingUpdate {
    /** New logo as raw base64 (no data: URL prefix), or undefined to keep the stored image. */
    logoBase64?: string;
    /** MIME type for logoBase64; required when it is set. */
    contentType?: string;
    /** Desired header logo height in CSS pixels (server clamps to 16–52). */
    logoHeightPx: number;
    /** True to delete the stored logo and revert the header to the default. */
    removeLogo?: boolean;
}

/**
 * Builds the URL for the stored logo image. The version query parameter makes
 * the URL unique per save, so the aggressive browser caching the server asks
 * for (immutable, 1 year) can never show a stale logo.
 */
export const logoUrl = (version: number) => `/api/branding/logo?v=${version}`;

/** Current branding state; null on failure so callers can fall back to the default logo. */
export async function getBranding(): Promise<BrandingDto | null> {
    try { return (await api.get<BrandingDto>('/api/branding')).data; }
    catch { return null; }
}

/** Saves branding; throws on failure so the Settings page can surface the server's message. */
export async function saveBranding(update: BrandingUpdate): Promise<BrandingDto> {
    return (await api.put<BrandingDto>('/api/branding', update)).data;
}
