/*
 * ReportAdoption — "who is actually using which reports?"
 *
 * What it shows:
 *   - Four KPI stat cards: total opens, distinct reports viewed, average
 *     opens per report, and the single most-opened report.
 *   - A sortable table of every report opened in the selected window
 *     (report name, catalog path, open count, unique users, first/last open).
 *   - Double-clicking a table row opens a modal with the per-user breakdown
 *     for that report: each user's open count and their first/last view.
 *
 * API endpoints:
 *   GET /api/pbiserver/adoption        ?days=N               → main table rows (ReportAdoptionItem[])
 *   GET /api/pbiserver/adoption/users  ?itemPath=…&days=N    → modal rows      (ReportAdoptionUserItem[])
 *   GET /api/app/info                                        → server badge next to the page title
 *
 * The underlying data is report-open activity from the Report Server
 * database's ExecutionLog3 view, aggregated server-side.
 *
 * Notable UX:
 *   - Day-window selector (30/90/180/365) — refetches the table.
 *   - Free-text search over report name and path, plus an "Area" dropdown
 *     that filters by the top-level catalog folder; both filters are applied
 *     client-side so they're instant.
 *   - Tables are TanStack Table v8 in fully-controlled mode; the modal's
 *     table adds client-side pagination (the main table shows all rows).
 *   - The KPI cards are computed from the *unfiltered* dataset, so they
 *     describe the whole window even while a search filter is active.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useReactTable, getCoreRowModel, getSortedRowModel, getPaginationRowModel, createColumnHelper, type SortingState } from '@tanstack/react-table';
import Modal from 'react-bootstrap/Modal';
import DataTable from '../Shared/DataTable';
import Pagination from '../Shared/Pagination';
import ServerBadge from '../Shared/ServerBadge';
import {
    getAdoption, getAdoptionUsers,
    type ReportAdoptionItem, type ReportAdoptionUserItem,
} from '../../services/pbiServerService';
import { getAppInfo, type AppInfo } from '../../services/appService';
import { formatDateTime, formatUserName, pathArea } from '../../utils/formatters';

// TanStack Table column helpers — one per row type (main table vs modal table)
// so accessor names are type-checked against the right interface.
const col = createColumnHelper<ReportAdoptionItem>();
const userCol = createColumnHelper<ReportAdoptionUserItem>();
const DAY_OPTIONS = [30, 90, 180, 365];   // choices for the day-window selector

/**
 * Renders a catalog path cell: ellipsis-truncated via the .cell-path class,
 * with the full path recoverable through the native title tooltip. Falls back
 * to a muted dash when the API row has no path.
 */
const pathCell = (v?: string) =>
    v ? <span title={v} className="cell-path">{v}</span> : <span className="muted-dash">--</span>;

/**
 * Report Adoption page component. Fetches the per-report open summary for the
 * selected day window, derives KPIs/filters with useMemo, and manages a
 * drill-down modal (opened by double-clicking a row) that lazily fetches the
 * per-user breakdown for that one report.
 */
const ReportAdoption = () => {
    const [items, setItems] = useState<ReportAdoptionItem[]>([]);   // full window dataset (unfiltered)
    const [loading, setLoading] = useState(true);
    const [days, setDays] = useState(90);                            // selected look-back window
    const [search, setSearch] = useState('');                        // free-text filter (name or path)
    const [area, setArea] = useState('');                            // top-level folder filter ('' = all)
    // Default sort: most-opened reports first.
    const [sorting, setSorting] = useState<SortingState>([{ id: 'reportOpens', desc: true }]);
    const [appInfo, setAppInfo] = useState<AppInfo | null>(null);    // for the "connected server" badge

    useEffect(() => { getAppInfo().then(setAppInfo); }, []);

    /* ── per-user detail (drill-down modal) ── */
    // `detail` doubles as the modal's open/closed flag: non-null = open, and
    // it carries the clicked report's name/path for the modal header.
    const [detail, setDetail] = useState<ReportAdoptionItem | null>(null);
    const [users, setUsers] = useState<ReportAdoptionUserItem[]>([]);
    const [loadingUsers, setLoadingUsers] = useState(false);
    // Modal table state lives separately from the main table's so opening a
    // drill-down never disturbs the sort/page of the table behind it.
    const [userSorting, setUserSorting] = useState<SortingState>([{ id: 'opensByUser', desc: true }]);
    const [userPageIndex, setUserPageIndex] = useState(0);
    const [userPageSize, setUserPageSize] = useState(10);

    // Refetch when the day window changes (useCallback keeps the effect's
    // dependency stable so it only fires on a real `days` change).
    const fetchData = useCallback(async () => {
        setLoading(true);
        setItems(await getAdoption(days));
        setLoading(false);
    }, [days]);

    useEffect(() => { fetchData(); }, [fetchData]);

    // Options for the "Area" dropdown: the distinct set of top-level catalog
    // folders (first path segment) present in the current dataset, sorted.
    // Derived from the data itself, so the dropdown only ever offers areas
    // that actually contain opened reports.
    const areas = useMemo(() => {
        const set = new Set<string>();
        items.forEach(i => { const a = pathArea(i.itemPath); if (a) set.add(a); });
        return Array.from(set).sort();
    }, [items]);

    // Client-side filtering: area match AND (name OR path contains the query,
    // case-insensitive). Both filters are optional; an empty filter passes
    // everything. Runs in memory, so typing feels instant.
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return items.filter(i =>
            (!area || pathArea(i.itemPath) === area) &&
            (!q || (i.reportName || '').toLowerCase().includes(q) || (i.itemPath || '').toLowerCase().includes(q)));
    }, [items, search, area]);

    // KPI cards — intentionally computed from `items` (the full dataset), not
    // `filtered`, so the headline numbers describe the whole window even while
    // a search/area filter narrows the table below.
    const kpis = useMemo(() => {
        const totalOpens = items.reduce((s, i) => s + i.reportOpens, 0);
        const reportCount = items.length;
        const avg = reportCount ? Math.round(totalOpens / reportCount) : 0;
        // Single-pass max: `?? -1` makes the first item always win over the null seed.
        const top = items.reduce<ReportAdoptionItem | null>((m, i) => (i.reportOpens > (m?.reportOpens ?? -1) ? i : m), null);
        return { totalOpens, reportCount, avg, top };
    }, [items]);

    // Row double-click handler: open the modal immediately (with cleared rows
    // + spinner), reset its sort/page so every drill-down starts fresh, then
    // fetch that report's per-user breakdown keyed by catalog itemPath.
    const openDetail = async (r: ReportAdoptionItem) => {
        setDetail(r); setUsers([]); setLoadingUsers(true);
        setUserSorting([{ id: 'opensByUser', desc: true }]); setUserPageIndex(0);
        setUsers(await getAdoptionUsers(r.itemPath || '', days));
        setLoadingUsers(false);
    };

    // Modal table columns. formatUserName() turns the raw audit log account
    // (DOMAIN\first.last) into a friendly display name.
    const userColumns = useMemo(() => [
        userCol.accessor('userName', { header: 'User', cell: ({ getValue }) => { const v = getValue(); return <span style={{ fontWeight: 600 }}>{v ? formatUserName(v) : '--'}</span>; } }),
        userCol.accessor('opensByUser', { header: 'Opens', cell: ({ getValue }) => <span className="badge badge-blue">{getValue().toLocaleString()}</span> }),
        userCol.accessor('firstOpenByUser', { header: 'First', cell: ({ getValue }) => formatDateTime(getValue()) }),
        userCol.accessor('lastOpenByUser', { header: 'Last', cell: ({ getValue }) => formatDateTime(getValue()) }),
    ], []);

    // Modal table instance: fully-controlled sorting AND pagination (state
    // lives in this component, TanStack only computes the row models).
    // enableSortingRemoval:false means clicking a header cycles asc/desc and
    // never returns to "unsorted".
    const usersTable = useReactTable({
        data: users, columns: userColumns,
        state: { sorting: userSorting, pagination: { pageIndex: userPageIndex, pageSize: userPageSize } },
        onSortingChange: setUserSorting,
        // TanStack passes either a new state object or an updater function of
        // the previous state — resolve both forms before writing to our state.
        onPaginationChange: updater => {
            const next = typeof updater === 'function' ? updater({ pageIndex: userPageIndex, pageSize: userPageSize }) : updater;
            setUserPageIndex(next.pageIndex); setUserPageSize(next.pageSize);
        },
        getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(), enableSortingRemoval: false,
    });
    const userTotalPages = usersTable.getPageCount();

    // Main table columns for the per-report adoption summary.
    const columns = useMemo(() => [
        col.accessor('reportName', { header: 'Report', cell: ({ getValue }) => <span style={{ fontWeight: 600 }}>{getValue() || '--'}</span> }),
        col.accessor('itemPath', { header: 'Path', cell: ({ getValue }) => pathCell(getValue()) }),
        col.accessor('reportOpens', { header: 'Opens', cell: ({ getValue }) => <span className="badge badge-blue">{getValue().toLocaleString()}</span> }),
        col.accessor('uniqueUsers', { header: 'Unique Users' }),
        col.accessor('firstOpen', { header: 'First Open', cell: ({ getValue }) => formatDateTime(getValue()) }),
        col.accessor('lastOpen', { header: 'Last Open', cell: ({ getValue }) => formatDateTime(getValue()) }),
    ], []);

    // Main table: sorts the already-filtered rows; no pagination row model,
    // so every matching report renders in one scrollable table.
    const table = useReactTable({
        data: filtered, columns, state: { sorting }, onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), enableSortingRemoval: false,
    });

    return (
        <div className="page">
            <div className="page-header">
                <div>
                    <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <i className="bi bi-bar-chart-line" /> Report Adoption
                        {appInfo && <ServerBadge configured={appInfo.reportServer?.configured} host={appInfo.reportServer?.host} />}
                    </h1>
                    <p className="page-subtitle">Power BI report opens (last {days} days) — double-click a report for per-user detail</p>
                </div>
            </div>

            {/* KPI stat cards — computed from the full (unfiltered) window. */}
            <div className="card-grid" style={{ marginBottom: 16 }}>
                <div className="stat-card">
                    <div className="stat-icon"><i className="bi bi-eye" /></div>
                    <div><div className="stat-value">{kpis.totalOpens.toLocaleString()}</div><div className="stat-label">Total Opens</div></div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon"><i className="bi bi-bar-chart-line" /></div>
                    <div><div className="stat-value">{kpis.reportCount.toLocaleString()}</div><div className="stat-label">Reports</div></div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon"><i className="bi bi-graph-up" /></div>
                    <div><div className="stat-value">{kpis.avg.toLocaleString()}</div><div className="stat-label">Avg Opens / Report</div></div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon"><i className="bi bi-trophy" /></div>
                    <div style={{ minWidth: 0 }}>
                        <div className="stat-value">{kpis.top ? kpis.top.reportOpens.toLocaleString() : '0'}</div>
                        <div className="stat-label" title={kpis.top?.reportName || ''} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{kpis.top?.reportName || 'Most Opened'}</div>
                    </div>
                </div>
            </div>

            {/* Discoverability hint — the double-click drill-down isn't obvious otherwise. */}
            <div className="info-bar">
                <i className="bi bi-info-circle" />
                <div>
                    <p className="info-bar-title">See who's viewing each report</p>
                    <p><strong>Double-click any report</strong> to open a per-user breakdown — how many times each person opened it, and their first and last view in this window.</p>
                </div>
            </div>

            {/* Toolbar: client-side search + area filter, and the server-side day window. */}
            <div className="toolbar">
                <div className="search-box">
                    <i className="bi bi-search" />
                    <input type="text" aria-label="Search report or path" placeholder="Search report or path..." value={search} onChange={e => setSearch(e.target.value)} />
                </div>
                <div className="toolbar-select">
                    <label><i className="bi bi-diagram-3" /> Area</label>
                    <select value={area} onChange={e => setArea(e.target.value)}>
                        <option value="">All areas</option>
                        {areas.map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                </div>
                {/* Changing the window refetches from the API (unlike the two filters above). */}
                <select className="filter-select" value={days} onChange={e => setDays(Number(e.target.value))}>
                    {DAY_OPTIONS.map(d => <option key={d} value={d}>Last {d} days</option>)}
                </select>
            </div>

            {/* Main table; double-clicking a row opens the per-user modal. The empty
                message covers both "genuinely no activity" and "connection not set up",
                since the service layer maps errors to an empty array. */}
            <DataTable table={table} loading={loading} loadingMessage="Loading adoption data..."
                emptyMessage="No report opens in this window (or the report server connection isn't configured — see Settings)."
                onRowDoubleClick={openDetail} />

            {/* Per-user drill-down modal — `detail` being non-null keeps it open. */}
            <Modal show={!!detail} onHide={() => setDetail(null)} centered size="lg">
                <Modal.Header closeButton className="modal-header-blue">
                    <Modal.Title style={{ fontSize: '1.1rem' }}><i className="bi bi-people me-2" /> {detail?.reportName} — Users</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <div className="text-muted" style={{ fontSize: '0.82rem', marginBottom: 10 }}>
                        {detail?.itemPath}{!loadingUsers && users.length > 0 && <> · {users.length.toLocaleString()} user{users.length === 1 ? '' : 's'}</>}
                    </div>
                    <DataTable table={usersTable} loading={loadingUsers} loadingMessage="Loading users..."
                        emptyMessage="No users in this window." />
                    {/* Pager only appears when the user list actually spans multiple pages. */}
                    {!loadingUsers && userTotalPages > 1 && (
                        <Pagination page={userPageIndex + 1} totalPages={userTotalPages} pageSize={userPageSize}
                            onPageChange={p => setUserPageIndex(p - 1)} onPageSizeChange={setUserPageSize} pageSizeOptions={[10, 25, 50]} />
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <button className="btn-ghost" onClick={() => setDetail(null)}>Close</button>
                </Modal.Footer>
            </Modal>
        </div>
    );
};

export default ReportAdoption;
