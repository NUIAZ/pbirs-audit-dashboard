import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useReactTable, getCoreRowModel, getSortedRowModel, getPaginationRowModel, createColumnHelper, type SortingState } from '@tanstack/react-table';
import DataTable from '../Shared/DataTable';
import Pagination from '../Shared/Pagination';
import ServerBadge from '../Shared/ServerBadge';
import { getRefreshSummary, type RefreshSummaryItem } from '../../services/pbiServerService';
import { getAppInfo, type AppInfo } from '../../services/appService';
import { formatDateTime } from '../../utils/formatters';

const col = createColumnHelper<RefreshSummaryItem>();
const DAY_OPTIONS = [30, 90, 180, 365];

const pathCell = (v?: string) =>
    v ? <span title={v} className="cell-path">{v}</span> : <span className="muted-dash">--</span>;

const RefreshHistory = () => {
    const [rows, setRows] = useState<RefreshSummaryItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [days, setDays] = useState(90);
    const [search, setSearch] = useState('');
    const [sorting, setSorting] = useState<SortingState>([]);
    const [pageIndex, setPageIndex] = useState(0);
    const [pageSize, setPageSize] = useState(25);
    const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
    const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'failed'>('all');

    useEffect(() => { getAppInfo().then(setAppInfo); }, []);

    const fetchData = useCallback(async () => {
        setLoading(true);
        setRows(await getRefreshSummary(days));
        setPageIndex(0);
        setLoading(false);
    }, [days]);

    useEffect(() => { fetchData(); }, [fetchData]);

    const kpis = useMemo(() => {
        const total = rows.reduce((s, r) => s + (r.refreshCount || 0), 0);
        const success = rows.reduce((s, r) => s + (r.successCount || 0), 0);
        const failed = rows.reduce((s, r) => s + (r.failedCount || 0), 0);
        const weighted = rows.reduce((s, r) => s + (r.avgDurationSec || 0) * (r.refreshCount || 0), 0);
        const avg = total ? Math.round(weighted / total) : 0;
        const successRate = total ? Math.round((success / total) * 100) : 0;
        const durations = rows.map(r => r.avgDurationSec).filter((d): d is number => d != null && d > 0);
        const minDur = durations.length ? Math.min(...durations) : 0;
        const maxDur = durations.length ? Math.max(...durations) : 0;
        return { total, success, failed, avg, successRate, minDur, maxDur };
    }, [rows]);

    // Cards filter the grid: Failed → reports with any failures; Succeeded → fully-clean reports.
    const applyCard = (f: 'all' | 'success' | 'failed') => { setStatusFilter(prev => (prev === f ? 'all' : f)); setPageIndex(0); };
    const cardStyle = (f: 'success' | 'failed' | 'all'): CSSProperties => ({
        cursor: 'pointer',
        ...(statusFilter === f ? { borderColor: 'var(--accent-color)', boxShadow: '0 0 0 2px color-mix(in srgb, var(--accent-color) 30%, transparent)' } : {}),
    });

    const filtered = useMemo(() => {
        let data = rows;
        if (statusFilter === 'failed') data = data.filter(r => (r.failedCount || 0) > 0);
        else if (statusFilter === 'success') data = data.filter(r => (r.failedCount || 0) === 0);
        const q = search.trim().toLowerCase();
        if (q) data = data.filter(r => (r.reportName || '').toLowerCase().includes(q) || (r.itemPath || '').toLowerCase().includes(q));
        return data;
    }, [rows, search, statusFilter]);

    const columns = useMemo(() => [
        col.accessor('reportName', { header: 'Report', cell: ({ getValue }) => <span style={{ fontWeight: 600 }}>{getValue() || '--'}</span> }),
        col.accessor('itemPath', { header: 'Path', cell: ({ getValue }) => pathCell(getValue()) }),
        col.accessor('refreshCount', { header: 'Refreshes', cell: ({ getValue }) => <span className="badge badge-blue">{getValue()}</span> }),
        col.accessor('successCount', { header: 'Success', cell: ({ getValue }) => <span className="badge badge-green">{getValue()}</span> }),
        col.accessor('failedCount', { header: 'Failed', cell: ({ getValue }) => getValue() > 0 ? <span className="badge badge-red">{getValue()}</span> : <span className="muted-dash">0</span> }),
        col.accessor('avgDurationSec', { header: 'Avg (s)', cell: ({ getValue }) => getValue() ?? <span className="muted-dash">--</span> }),
        col.accessor('lastRefresh', { header: 'Last Refresh', cell: ({ getValue }) => formatDateTime(getValue()) }),
    ], []);

    const table = useReactTable({
        data: filtered, columns,
        state: { sorting, pagination: { pageIndex, pageSize } },
        onSortingChange: setSorting,
        onPaginationChange: updater => {
            const next = typeof updater === 'function' ? updater({ pageIndex, pageSize }) : updater;
            setPageIndex(next.pageIndex); setPageSize(next.pageSize);
        },
        getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(), enableSortingRemoval: false,
    });
    const totalPages = table.getPageCount();

    return (
        <div className="page">
            <div className="page-header">
                <div>
                    <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <i className="bi bi-arrow-repeat" /> Refresh History
                        {appInfo && <ServerBadge configured={appInfo.reportServer?.configured} host={appInfo.reportServer?.host} />}
                    </h1>
                    <p className="page-subtitle">Power BI dataset refreshes per report (last {days} days) — click a card to filter</p>
                </div>
            </div>

            <div className="card-grid cards-5 compact" style={{ marginBottom: 16 }}>
                <div className="stat-card" style={cardStyle('all')} onClick={() => applyCard('all')} title="Show all reports">
                    <div className="stat-icon"><i className="bi bi-arrow-repeat" /></div>
                    <div><div className="stat-value">{kpis.total.toLocaleString()}</div><div className="stat-label">Total Refreshes</div></div>
                </div>
                <div className="stat-card" style={cardStyle('success')} onClick={() => applyCard('success')} title="Filter to reports with no failures">
                    <div className="stat-icon success"><i className="bi bi-check-circle" /></div>
                    <div><div className="stat-value">{kpis.success.toLocaleString()}</div><div className="stat-label">Succeeded</div></div>
                </div>
                <div className="stat-card" style={cardStyle('failed')} onClick={() => applyCard('failed')} title="Filter to reports with failures">
                    <div className="stat-icon danger"><i className="bi bi-exclamation-triangle" /></div>
                    <div><div className="stat-value">{kpis.failed.toLocaleString()}</div><div className="stat-label">Failed ({kpis.successRate}% ok)</div></div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon"><i className="bi bi-stopwatch" /></div>
                    <div><div className="stat-value">{kpis.avg.toLocaleString()}s</div><div className="stat-label">Avg Duration</div></div>
                </div>
                <div className="stat-card">
                    <div className="stat-icon"><i className="bi bi-speedometer2" /></div>
                    <div><div className="stat-value" style={{ fontSize: '1.1rem' }}>{kpis.minDur.toLocaleString()}s / {kpis.maxDur.toLocaleString()}s</div><div className="stat-label">Min / Max Duration</div></div>
                </div>
            </div>

            <div className="toolbar">
                <div className="search-box">
                    <i className="bi bi-search" />
                    <input type="text" aria-label="Search report or path" placeholder="Search report or path..." value={search} onChange={e => { setSearch(e.target.value); setPageIndex(0); }} />
                </div>
                {statusFilter !== 'all' && (
                    <button className="btn-secondary btn-sm" onClick={() => setStatusFilter('all')} title="Clear filter">
                        <i className="bi bi-funnel-fill" /> {statusFilter === 'success' ? 'No-failure reports' : 'Reports with failures'} <i className="bi bi-x-lg" style={{ fontSize: '0.7rem' }} />
                    </button>
                )}
                <select className="filter-select" value={days} onChange={e => setDays(Number(e.target.value))} style={{ marginLeft: 'auto' }}>
                    {DAY_OPTIONS.map(d => <option key={d} value={d}>Last {d} days</option>)}
                </select>
            </div>

            <DataTable table={table} loading={loading} loadingMessage="Loading refresh data..."
                emptyMessage="No refreshes in this window (or the report server connection isn't configured — see Settings)." />

            {!loading && totalPages > 1 && (
                <Pagination page={pageIndex + 1} totalPages={totalPages} pageSize={pageSize}
                    onPageChange={p => setPageIndex(p - 1)} onPageSizeChange={setPageSize} />
            )}
        </div>
    );
};

export default RefreshHistory;
