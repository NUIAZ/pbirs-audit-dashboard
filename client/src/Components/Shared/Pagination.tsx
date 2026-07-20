interface PaginationProps {
    page: number;
    totalPages: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    pageSizeOptions?: number[];
}

function buildPageNumbers(page: number, total: number): (number | '...')[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages: (number | '...')[] = [1];
    if (page > 3) pages.push('...');
    for (let i = Math.max(2, page - 1); i <= Math.min(total - 1, page + 1); i++) pages.push(i);
    if (page < total - 2) pages.push('...');
    pages.push(total);
    return pages;
}

const Pagination = ({ page, totalPages, pageSize, onPageChange, onPageSizeChange, pageSizeOptions = [25, 50, 100] }: PaginationProps) => {
    return (
        <nav className="pagination-row" aria-label="Pagination">
            <div className="pagination-controls">
                <button className="page-btn" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page">Prev</button>
                {buildPageNumbers(page, totalPages).map((p, i) =>
                    p === '...'
                        ? <span key={`e${i}`} style={{ padding: '0 4px', color: 'var(--text-muted)' }}>...</span>
                        : <button key={p} className={`page-btn${p === page ? ' active' : ''}`} aria-label={`Page ${p}`} aria-current={p === page ? 'page' : undefined} onClick={() => onPageChange(p)}>{p}</button>
                )}
                <button className="page-btn" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} aria-label="Next page">Next</button>
            </div>
            <select className="page-size-select" aria-label="Rows per page" value={pageSize} onChange={e => { onPageSizeChange(Number(e.target.value)); onPageChange(1); }}>
                {pageSizeOptions.map(s => <option key={s} value={s}>{s} per page</option>)}
            </select>
        </nav>
    );
};

export default Pagination;
