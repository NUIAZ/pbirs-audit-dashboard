export function formatDateTime(value?: string | null): string {
    if (!value) return '--';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '--';
    return d.toLocaleString(undefined, {
        year: 'numeric', month: 'short', day: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
}

/** "DOMAIN\first.last" → "First Last" (best effort for AD-style user names). */
export function formatUserName(adName?: string): string {
    if (!adName) return '';
    const name = adName.includes('\\') ? adName.split('\\')[1] : adName;
    return name
        .split('.')
        .filter(Boolean)
        .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(' ');
}

// ── Report path helpers (PBIRS Catalog paths like /Sales/Regional Reports/My Report) ──

/** First path segment — the report's "area". `fallback` when the path is empty. */
export function pathArea(path?: string, fallback = ''): string {
    const seg = (path || '').split('/').map(s => s.trim()).filter(Boolean);
    return seg.length ? seg[0] : fallback;
}

/** Folder the report lives in (the segment before its name) — distinguishes same-named reports. */
export function parentFolder(path?: string): string {
    const seg = (path || '').split('/').filter(Boolean);
    return seg.length >= 2 ? seg[seg.length - 2] : '';
}

/** Display name for a report: its name, else the last path segment, else "--". */
export function shortName(name?: string, path?: string): string {
    return name || (path || '').split('/').filter(Boolean).pop() || '--';
}
