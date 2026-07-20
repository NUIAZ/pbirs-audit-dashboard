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

const col = createColumnHelper<ReportAdoptionItem>();
const userCol = createColumnHelper<ReportAdoptionUserItem>();
const DAY_OPTIONS = [30, 90, 180, 365];

const pathCell = (v?: string) =>
    v ? <span title={v} className="cell-path">{v}</span> : <span className="muted-dash">--</span>;

const ReportAdoption = () => {
    const [items, setItems] = useState<ReportAdoptionItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [days, setDays] = useState(90);
    const [search, setSearch] = useState('');
    const [area, setArea] = useState('');
    const [sorting, setSorting] = useState<SortingState>([{ id: 'reportOpens', desc: true }]);
    const [appInfo, setAppInfo] = useState<AppInfo | null>(null);

    useEffect(() => { getAppInfo().then(setAppInfo); }, []);

    /* per-user detail */
    const [detail, setDetail] = useState<ReportAdoptionItem | null>(null);
    const [users, setUsers] = useState<ReportAdoptionUserItem[]>([]);
    const [loadingUsers, setLoadingUsers] = useState(false);
    const [userSorting, setUserSorting] = useState<SortingState>([{ id: 'opensByUser', desc: true }]);
    const [userPageIndex, setUserPageIndex] = useState(0);
    const [userPageSize, setUserPageSize] = useState(10);

    const fetchData = useCallback(async () => {
        setLoading(true);
        setItems(await getAdoption(days));
        setLoading(false);
    }, [days]);

    useEffect(() => { fetchData(); }, [fetchData]);

    const areas = useMemo(() => {
        const set = new Set<string>();
        items.forEach(i => { const a = pathArea(i.itemPath); if (a) set.add(a); });
        return Array.from(set).sort();
    }, [items]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return items.filter(i =>
            (!area || pathArea(i.itemPath) === area) &&
            (!q || (i.reportName || '').toLowerCase().includes(q) || (i.itemPath || '').toLowerCase().includes(q)));
    }, [items, search, area]);

    const kpis = useMemo(() => {
        const totalOpens = items.reduce((s, i) => s + i.reportOpens, 0);
        const reportCount = items.length;
        const avg = reportCount ? Math.round(totalOpens / reportCount) : 0;
        const top = items.reduce<ReportAdoptionItem | null>((m, i) => (i.reportOpens > (m?.reportOpens ?? -1) ? i : m), null);
        return { totalOpens, reportCount, avg, top };
    }, [items]);

    const openDetail = async (r: ReportAdoptionItem) => {
        setDetail(r); setUsers([]); setLoadingUsers(true);
        setUserSorting([{ id: 'opensByUser', desc: true }]); setUserPageIndex(0);
        setUsers(await getAdoptionUsers(r.itemPath || '', days));
        setLoadingUsers(false);
    };

    const userColumns = useMemo(() => [
        userCol.accessor('userName', { header: 'User', cell: ({ getValue }) => { const v = getValue(); return <span style={{ fontWeight: 600 }}>{v ? formatUserName(v) : '--'}</span>; } }),
        userCol.accessor('opensByUser', { header: 'Opens', cell: ({ getValue }) => <span className="badge badge-blue">{getValue().toLocaleString()}</span> }),
        userCol.accessor('firstOpenByUser', { header: 'First', cell: ({ getValue }) => formatDateTime(getValue()) }),
        userCol.accessor('lastOpenByUser', { header: 'Last', cell: ({ getValue }) => formatDateTime(getValue()) }),
    ], []);

    const usersTable = useReactTable({
        data: users, columns: userColumns,
        state: { sorting: userSorting, pagination: { pageIndex: userPageIndex, pageSize: userPageSize } },
        onSortingChange: setUserSorting,
        onPaginationChange: updater => {
            const next = typeof updater === 'function' ? updater({ pageIndex: userPageIndex, pageSize: userPageSize }) : updater;
            setUserPageIndex(next.pageIndex); setUserPageSize(next.pageSize);
        },
        getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(), enableSortingRemoval: false,
    });
    const userTotalPages = usersTable.getPageCount();

    const columns = useMemo(() => [
        col.accessor('reportName', { header: 'Report', cell: ({ getValue }) => <span style={{ fontWeight: 600 }}>{getValue() || '--'}</span> }),
        col.accessor('itemPath', { header: 'Path', cell: ({ getValue }) => pathCell(getValue()) }),
        col.accessor('reportOpens', { header: 'Opens', cell: ({ getValue }) => <span className="badge badge-blue">{getValue().toLocaleString()}</span> }),
        col.accessor('uniqueUsers', { header: 'Unique Users' }),
        col.accessor('firstOpen', { header: 'First Open', cell: ({ getValue }) => formatDateTime(getValue()) }),
        col.accessor('lastOpen', { header: 'Last Open', cell: ({ getValue }) => formatDateTime(getValue()) }),
    ], []);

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

            <div className="info-bar">
                <i className="bi bi-info-circle" />
                <div>
                    <p className="info-bar-title">See who's viewing each report</p>
                    <p><strong>Double-click any report</strong> to open a per-user breakdown — how many times each person opened it, and their first and last view in this window.</p>
                </div>
            </div>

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
                <select className="filter-select" value={days} onChange={e => setDays(Number(e.target.value))}>
                    {DAY_OPTIONS.map(d => <option key={d} value={d}>Last {d} days</option>)}
                </select>
            </div>

            <DataTable table={table} loading={loading} loadingMessage="Loading adoption data..."
                emptyMessage="No report opens in this window (or the report server connection isn't configured — see Settings)."
                onRowDoubleClick={openDetail} />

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
