/*
 * Pagination.tsx — Controlled pagination bar (page buttons + page-size
 * selector).
 *
 * Used by ReportAdoption.tsx and RefreshHistory.tsx beneath their
 * DataTables. It is fully controlled and stateless: the calling page owns
 * the current page and page size (usually mirroring a TanStack Table's
 * pagination state) and this component only reports user intent through the
 * two callbacks.
 *
 * Convention note: this component speaks in 1-based page numbers, while
 * TanStack Table uses a 0-based pageIndex — callers convert at the boundary
 * (they pass `pageIndex + 1` in and subtract 1 in onPageChange).
 */

interface PaginationProps {
    /** Current page, 1-based. */
    page: number;
    /** Total number of pages (computed by the caller from row count / page size). */
    totalPages: number;
    /** Current rows-per-page value shown in the selector. */
    pageSize: number;
    /** Called with the new 1-based page when the user navigates. */
    onPageChange: (page: number) => void;
    /** Called with the new page size; the component also resets to page 1 (see the select's onChange). */
    onPageSizeChange: (size: number) => void;
    /** Choices offered in the rows-per-page dropdown. */
    pageSizeOptions?: number[];
}

/**
 * Builds the list of page buttons to display, inserting '...' gaps so the
 * bar stays compact for large page counts.
 *
 * Rules:
 *   - 7 pages or fewer: show every page ([1 2 3 4 5 6 7]).
 *   - Otherwise: always show first and last, plus a sliding window of the
 *     current page ± 1, with ellipses where pages are skipped.
 *     e.g. page 5 of 20 → [1, '...', 4, 5, 6, '...', 20]
 *   - The `page > 3` / `page < total - 2` guards drop an ellipsis when the
 *     window already touches the first/last page, avoiding "1 ... 2".
 */
function buildPageNumbers(page: number, total: number): (number | '...')[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages: (number | '...')[] = [1];
    if (page > 3) pages.push('...');
    // Window of current page ± 1, clamped to (2 .. total-1) since the first
    // and last pages are always rendered explicitly.
    for (let i = Math.max(2, page - 1); i <= Math.min(total - 1, page + 1); i++) pages.push(i);
    if (page < total - 2) pages.push('...');
    pages.push(total);
    return pages;
}

/**
 * Pagination bar: Prev / numbered pages with ellipses / Next, plus a
 * rows-per-page selector. Stateless — all state lives in the caller.
 */
const Pagination = ({ page, totalPages, pageSize, onPageChange, onPageSizeChange, pageSizeOptions = [25, 50, 100] }: PaginationProps) => {
    return (
        <nav className="pagination-row" aria-label="Pagination">
            <div className="pagination-controls">
                {/* Prev/Next disable at the ends rather than clamping in the callback. */}
                <button className="page-btn" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page">Prev</button>
                {buildPageNumbers(page, totalPages).map((p, i) =>
                    p === '...'
                        // Ellipses are keyed by list position: two can appear at once
                        // and neither maps to a page number.
                        ? <span key={`e${i}`} style={{ padding: '0 4px', color: 'var(--text-muted)' }}>...</span>
                        : <button key={p} className={`page-btn${p === page ? ' active' : ''}`} aria-label={`Page ${p}`} aria-current={p === page ? 'page' : undefined} onClick={() => onPageChange(p)}>{p}</button>
                )}
                <button className="page-btn" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} aria-label="Next page">Next</button>
            </div>
            {/* Changing the page size also jumps back to page 1 — the old page
                number may no longer exist under the new size. */}
            <select className="page-size-select" aria-label="Rows per page" value={pageSize} onChange={e => { onPageSizeChange(Number(e.target.value)); onPageChange(1); }}>
                {pageSizeOptions.map(s => <option key={s} value={s}>{s} per page</option>)}
            </select>
        </nav>
    );
};

export default Pagination;
