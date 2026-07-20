/*
 * formatters.ts — Small, dependency-free display helpers shared by the data
 * pages (PbiInsights, ReportAdoption, RefreshHistory).
 *
 * Two families of helpers live here:
 *   1. Value formatting: formatDateTime (ISO string → locale display) and
 *      formatUserName (AD account → friendly name).
 *   2. Catalog-path helpers: PBIRS stores every report under a
 *      forward-slash path like "/Sales/Regional Reports/My Report"; these
 *      helpers slice that path into the pieces the UI shows (top-level
 *      area, parent folder, display name).
 *
 * All helpers are defensive about missing input — they take optional
 * parameters and return a placeholder ('--' or '') rather than throwing,
 * because the API models mark most string fields as optional.
 */

/**
 * Formats an ISO 8601 date-time string (as sent by the API) for display in
 * the user's locale, e.g. "Jan 5, 2026, 09:30 AM". Returns "--" for
 * missing or unparseable values so table cells always have content.
 */
export function formatDateTime(value?: string | null): string {
    if (!value) return '--';
    const d = new Date(value);
    // Invalid date strings produce NaN time — show the placeholder instead
    // of the string "Invalid Date".
    if (isNaN(d.getTime())) return '--';
    // `undefined` locale = use the browser's current locale.
    return d.toLocaleString(undefined, {
        year: 'numeric', month: 'short', day: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
}

/**
 * "DOMAIN\first.last" → "First Last" (best effort for AD-style user names).
 *
 * The ExecutionLog records Windows account names. This strips the domain
 * prefix, splits the remainder on dots, and title-cases each part. Names
 * that don't follow the first.last convention degrade gracefully (a name
 * without dots is simply title-cased as one word).
 */
export function formatUserName(adName?: string): string {
    if (!adName) return '';
    // Drop the "DOMAIN\" prefix if present.
    const name = adName.includes('\\') ? adName.split('\\')[1] : adName;
    return name
        .split('.')
        .filter(Boolean) // guards against leading/trailing/double dots
        .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(' ');
}

// ── Report path helpers (PBIRS Catalog paths like /Sales/Regional Reports/My Report) ──

/**
 * First path segment — the report's "area". `fallback` when the path is empty.
 *
 * Used to group reports by their top-level folder (e.g. everything under
 * "/Sales/..." belongs to the "Sales" area). Segments are trimmed so paths
 * with stray spaces still group correctly.
 */
export function pathArea(path?: string, fallback = ''): string {
    const seg = (path || '').split('/').map(s => s.trim()).filter(Boolean);
    return seg.length ? seg[0] : fallback;
}

/**
 * Folder the report lives in (the segment before its name) — distinguishes
 * same-named reports.
 *
 * For "/Sales/Regional Reports/My Report" this returns "Regional Reports".
 * Returns '' when the path has fewer than two segments (a report at the
 * catalog root has no parent folder to show).
 */
export function parentFolder(path?: string): string {
    const seg = (path || '').split('/').filter(Boolean);
    return seg.length >= 2 ? seg[seg.length - 2] : '';
}

/**
 * Display name for a report: its name, else the last path segment, else "--".
 *
 * The API sometimes omits `reportName`; deriving the name from the tail of
 * the catalog path keeps tables readable in that case.
 */
export function shortName(name?: string, path?: string): string {
    return name || (path || '').split('/').filter(Boolean).pop() || '--';
}
