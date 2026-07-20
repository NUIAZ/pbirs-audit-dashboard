import { useEffect, useMemo, useState } from 'react';
import LoadingSpinner from '../Shared/LoadingSpinner';
import ServerBadge from '../Shared/ServerBadge';
import {
    getAdoption, getRefreshEvents, getRefreshSummary, getOpensPerDay,
    type ReportAdoptionItem, type RefreshEventItem, type RefreshSummaryItem, type OpensPerDayItem,
} from '../../services/pbiServerService';
import { getAppInfo, type AppInfo } from '../../services/appService';
import { shortName, parentFolder } from '../../utils/formatters';
import './PbiInsights.css';

const DAY_OPTIONS = [30, 90, 180, 365];
const DAILY_DAYS = 30;   // window for the per-day "Report Opens" / "Refresh Activity" charts
const SUCCESS = 'var(--success)';
const FAIL = 'var(--danger)';

const pad = (n: number) => String(n).padStart(2, '0');
const localDayKey = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const WD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const weekday = (dayKey: string) => { const d = new Date(dayKey + 'T00:00:00'); return isNaN(d.getTime()) ? '' : WD[d.getDay()]; };
const isWeekend = (dayKey: string) => { const d = new Date(dayKey + 'T00:00:00'); return d.getDay() === 0 || d.getDay() === 6; };
const mdLabel = (dayKey: string) => { const [, m, d] = dayKey.split('-'); return `${Number(m)}/${Number(d)}`; };

type ChartType = 'bar' | 'line';
type DayDatum = { day: string };
type DaySeries = { name: string; color: string; get: (d: DayDatum) => number };

/* ── Horizontal bar list (optional muted path hint under each label) ── */
function HBar({ data, accent }: { data: { label: string; value: number; sub?: number; hint?: string }[]; accent: string }) {
    const max = Math.max(1, ...data.map(d => d.value));
    if (data.length === 0) return <p className="text-muted">No data.</p>;
    return (
        <div className="hbar">
            {data.map((d, i) => (
                <div className="hbar-row" key={i}>
                    <div className="hbar-label" title={d.hint ? `${d.label} · ${d.hint}` : d.label}>
                        <span className="hbar-name">{d.label}</span>
                        {d.hint && <span className="hbar-hint">{d.hint}</span>}
                    </div>
                    <div className="hbar-track">
                        <div className="hbar-fill" style={{ width: `${(d.value / max) * 100}%`, background: accent }} />
                        {d.sub != null && d.sub > 0 && (
                            <div className="hbar-fill hbar-fail" style={{ width: `${(d.sub / max) * 100}%` }} title={`${d.sub} failed`} />
                        )}
                    </div>
                    <div className="hbar-value">{d.value.toLocaleString()}</div>
                </div>
            ))}
        </div>
    );
}

/* ── Donut (success vs failed) ── */
function Donut({ success, failed, size = 130 }: { success: number; failed: number; size?: number }) {
    const total = success + failed;
    const stroke = size * 0.14, r = (size - stroke) / 2, c = 2 * Math.PI * r;
    const frac = total ? success / total : 0;
    const pct = total ? Math.round(frac * 100) : 0;
    return (
        <div className="donut-wrap">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
                aria-label={`Refresh outcomes: ${pct}% success — ${success.toLocaleString()} succeeded, ${failed.toLocaleString()} failed`}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={FAIL} strokeWidth={stroke} opacity={total ? 1 : 0.15} />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={SUCCESS} strokeWidth={stroke}
                    strokeDasharray={`${c * frac} ${c}`} strokeDashoffset={c * 0.25} transform={`rotate(-90 ${size / 2} ${size / 2})`} strokeLinecap="butt" />
                <text x="50%" y="46%" textAnchor="middle" className="donut-pct">{pct}%</text>
                <text x="50%" y="62%" textAnchor="middle" className="donut-sub">success</text>
            </svg>
            <div className="donut-legend">
                <span><i className="donut-dot" style={{ background: SUCCESS }} /> Succeeded <b>{success.toLocaleString()}</b></span>
                <span><i className="donut-dot" style={{ background: FAIL }} /> Failed <b>{failed.toLocaleString()}</b></span>
            </div>
        </div>
    );
}

/* ── Per-day chart: bar (stacked columns) or line, switchable via chip ── */
function DayChart({ data, series, type, unit }: { data: DayDatum[]; series: DaySeries[]; type: ChartType; unit: string }) {
    const n = data.length;
    const dense = n > 16;                                   // 30-day view: thin out per-column chrome
    const step = Math.max(1, Math.ceil(n / 10));            // ~10 x-axis labels
    const sums = data.map(d => series.reduce((s, ser) => s + ser.get(d), 0));
    const lineMax = Math.max(1, ...data.flatMap(d => series.map(s => s.get(d))));
    const max = type === 'line' ? lineMax : Math.max(1, ...sums);
    const total = sums.reduce((a, b) => a + b, 0);
    const peak = Math.max(0, ...sums);
    const tip = (d: DayDatum) => `${d.day}: ${series.map(s => `${s.get(d)} ${s.name}`).join(', ')}`;

    return (
        <>
            {type === 'bar' ? (
                <div className={`colchart${dense ? ' is-dense' : ''}`}>
                    {data.map((d, i) => (
                        <div className={`colchart-col${isWeekend(d.day) ? ' is-weekend' : ''}`} key={i} title={tip(d)}>
                            {!dense && <div className="colchart-val">{sums[i] > 0 ? sums[i] : ''}</div>}
                            <div className="colchart-barwrap">
                                <div className="colchart-bar">
                                    {[...series].reverse().map((s, k) => {
                                        const v = s.get(d);
                                        return v > 0 ? <div key={k} className="colchart-seg" style={{ height: `${(v / max) * 100}%`, background: s.color }} /> : null;
                                    })}
                                    {sums[i] === 0 && <div className="colchart-zero" />}
                                </div>
                            </div>
                            {(i % step === 0) && <div className="colchart-label">{mdLabel(d.day)}</div>}
                            {!dense && <div className="colchart-wd">{weekday(d.day)}</div>}
                        </div>
                    ))}
                </div>
            ) : (
                <LineChart data={data} series={series} max={max} tip={tip} />
            )}
            <div className="chart-summary">{total.toLocaleString()} {unit} over {n} days · peak {peak.toLocaleString()}/day</div>
        </>
    );
}

/* ── Line variant for DayChart (crisp strokes via non-scaling-stroke; single series gets a soft area) ── */
function LineChart({ data, series, max, tip }: { data: DayDatum[]; series: DaySeries[]; max: number; tip: (d: DayDatum) => string }) {
    const W = 720, H = 200, padX = 10, padTop = 14, padBottom = 10;
    const innerW = W - padX * 2, innerH = H - padTop - padBottom;
    const n = data.length;
    const baseY = padTop + innerH;
    const xAt = (i: number) => padX + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
    const yAt = (v: number) => padTop + innerH - (v / max) * innerH;
    const colW = innerW / Math.max(1, n);
    return (
        <>
            <svg className="linechart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
                aria-label={`Trend over ${n} days: ${series.map(s => `${s.name} totalling ${data.reduce((t, d) => t + s.get(d), 0).toLocaleString()}`).join('; ')}`}>
                <line className="lc-axis" x1={padX} y1={baseY} x2={W - padX} y2={baseY} vectorEffect="non-scaling-stroke" />
                {series.map((s, si) => {
                    const pts = data.map((d, i) => `${xAt(i).toFixed(1)},${yAt(s.get(d)).toFixed(1)}`).join(' ');
                    return (
                        <g key={si}>
                            {series.length === 1 && <polygon points={`${padX},${baseY} ${pts} ${W - padX},${baseY}`} fill={s.color} opacity={0.12} />}
                            <polyline points={pts} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                        </g>
                    );
                })}
                {data.map((d, i) => (
                    <rect key={i} x={(xAt(i) - colW / 2).toFixed(1)} y={0} width={colW.toFixed(1)} height={H} fill="transparent"><title>{tip(d)}</title></rect>
                ))}
            </svg>
            {n > 0 && <div className="lc-dates"><span>{mdLabel(data[0].day)}</span><span>{mdLabel(data[n - 1].day)}</span></div>}
        </>
    );
}

/* ── Bar / Line toggle chip ── */
function ChartTypeChip({ value, onChange }: { value: ChartType; onChange: (t: ChartType) => void }) {
    return (
        <div className="chart-chip" role="group" aria-label="Chart type">
            <button type="button" className={value === 'bar' ? 'is-active' : ''} onClick={() => onChange('bar')} title="Bar chart"><i className="bi bi-bar-chart-fill" /> Bar</button>
            <button type="button" className={value === 'line' ? 'is-active' : ''} onClick={() => onChange('line')} title="Line chart"><i className="bi bi-graph-up" /> Line</button>
        </div>
    );
}

const PbiInsights = () => {
    const [days, setDays] = useState(90);
    const [loading, setLoading] = useState(true);
    const [adoption, setAdoption] = useState<ReportAdoptionItem[]>([]);
    const [events, setEvents] = useState<RefreshEventItem[]>([]);
    const [summary, setSummary] = useState<RefreshSummaryItem[]>([]);
    const [opensDaily, setOpensDaily] = useState<OpensPerDayItem[]>([]);
    const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
    const [opensChart, setOpensChart] = useState<ChartType>('bar');
    const [refreshChart, setRefreshChart] = useState<ChartType>('bar');

    useEffect(() => { getAppInfo().then(setAppInfo); }, []);

    useEffect(() => {
        let active = true;
        setLoading(true);
        Promise.all([getAdoption(days), getRefreshEvents(days, false), getRefreshSummary(days), getOpensPerDay(days)])
            .then(([a, e, s, o]) => { if (!active) return; setAdoption(a); setEvents(e); setSummary(s); setOpensDaily(o); setLoading(false); });
        return () => { active = false; };
    }, [days]);

    const topOpens = useMemo(() =>
        [...adoption].sort((a, b) => b.reportOpens - a.reportOpens).slice(0, 8)
            .map(a => ({ label: shortName(a.reportName, a.itemPath), value: a.reportOpens, hint: parentFolder(a.itemPath) })), [adoption]);

    const topRefresh = useMemo(() =>
        [...summary].sort((a, b) => b.refreshCount - a.refreshCount).slice(0, 8)
            .map(s => ({ label: shortName(s.reportName, s.itemPath), value: s.refreshCount, sub: s.failedCount, hint: parentFolder(s.itemPath) })), [summary]);

    const outcomes = useMemo(() => {
        const success = events.filter(e => e.status === 'rsSuccess').length;
        return { success, failed: events.length - success };
    }, [events]);

    const perDay = useMemo(() => {
        const map = new Map<string, { success: number; failed: number }>();
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const keys: string[] = [];
        for (let i = DAILY_DAYS - 1; i >= 0; i--) {
            const d = new Date(today); d.setDate(d.getDate() - i);
            const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            map.set(key, { success: 0, failed: 0 }); keys.push(key);
        }
        events.forEach(e => {
            const key = localDayKey(e.refreshStart);
            const b = map.get(key);
            if (b) { if (e.status === 'rsSuccess') b.success++; else b.failed++; }
        });
        return keys.map(k => ({ day: k, ...map.get(k)! }));
    }, [events]);

    const opensByDay = useMemo(() => {
        const map = new Map<string, number>();
        opensDaily.forEach(o => map.set(localDayKey(o.day), o.opens));
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const out: { day: string; opens: number }[] = [];
        for (let i = DAILY_DAYS - 1; i >= 0; i--) {
            const d = new Date(today); d.setDate(d.getDate() - i);
            const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            out.push({ day: key, opens: map.get(key) ?? 0 });
        }
        return out;
    }, [opensDaily]);

    const totalOpens = useMemo(() => adoption.reduce((s, a) => s + a.reportOpens, 0), [adoption]);

    return (
        <div className="page">
            <div className="page-header">
                <div>
                    <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <i className="bi bi-graph-up-arrow" /> Insights
                        {appInfo && <ServerBadge configured={appInfo.reportServer?.configured} host={appInfo.reportServer?.host} />}
                    </h1>
                    <p className="page-subtitle">Visual overview of Power BI adoption &amp; refreshes (last {days} days)</p>
                </div>
                <select className="filter-select days-select" value={days} onChange={e => setDays(Number(e.target.value))} title="Time window for the metrics on this page">
                    {DAY_OPTIONS.map(d => <option key={d} value={d}>Last {d} days</option>)}
                </select>
            </div>

            {loading ? (
                <LoadingSpinner label="Crunching audit data..." />
            ) : (
                <>
                    <div className="card-grid" style={{ marginBottom: 16 }}>
                        <div className="stat-card"><div className="stat-icon"><i className="bi bi-eye" /></div><div><div className="stat-value">{totalOpens.toLocaleString()}</div><div className="stat-label">Report Opens</div></div></div>
                        <div className="stat-card"><div className="stat-icon"><i className="bi bi-bar-chart-line" /></div><div><div className="stat-value">{adoption.length.toLocaleString()}</div><div className="stat-label">Reports Viewed</div></div></div>
                        <div className="stat-card"><div className="stat-icon"><i className="bi bi-arrow-repeat" /></div><div><div className="stat-value">{events.length.toLocaleString()}</div><div className="stat-label">Refreshes</div></div></div>
                        <div className="stat-card"><div className="stat-icon danger"><i className="bi bi-exclamation-triangle" /></div><div><div className="stat-value">{outcomes.failed.toLocaleString()}</div><div className="stat-label">Failed Refreshes</div></div></div>
                    </div>

                    <div className="chart-grid">
                        <div className="panel chart-span2">
                            <h2 className="panel-title"><i className="bi bi-trophy me-2" /> Top Reports by Opens <span className="text-muted" style={{ fontWeight: 400, fontSize: '0.78rem' }}>(last {days} days)</span></h2>
                            <HBar data={topOpens} accent="var(--accent-color)" />
                        </div>
                        <div className="panel">
                            <h2 className="panel-title"><i className="bi bi-pie-chart me-2" /> Refresh Outcomes</h2>
                            <Donut success={outcomes.success} failed={outcomes.failed} />
                        </div>
                        <div className="panel chart-wide">
                            <h2 className="panel-title chart-title-row">
                                <span><i className="bi bi-eye me-2" /> Report Opens (last {DAILY_DAYS} days)</span>
                                <ChartTypeChip value={opensChart} onChange={setOpensChart} />
                            </h2>
                            <DayChart type={opensChart} unit="opens" data={opensByDay}
                                series={[{ name: 'opens', color: 'var(--accent-color)', get: (d: any) => d.opens }]} />
                        </div>
                        <div className="panel chart-wide">
                            <h2 className="panel-title chart-title-row">
                                <span><i className="bi bi-calendar3 me-2" /> Refresh Activity (last {DAILY_DAYS} days)</span>
                                <ChartTypeChip value={refreshChart} onChange={setRefreshChart} />
                            </h2>
                            <DayChart type={refreshChart} unit="refreshes" data={perDay}
                                series={[{ name: 'succeeded', color: SUCCESS, get: (d: any) => d.success }, { name: 'failed', color: FAIL, get: (d: any) => d.failed }]} />
                            <div className="chart-legend">
                                <span><i className="donut-dot" style={{ background: SUCCESS }} /> Succeeded</span>
                                <span><i className="donut-dot" style={{ background: FAIL }} /> Failed</span>
                            </div>
                        </div>
                        <div className="panel chart-wide">
                            <h2 className="panel-title"><i className="bi bi-arrow-repeat me-2" /> Top Reports by Refresh Volume <span className="text-muted" style={{ fontWeight: 400, fontSize: '0.78rem' }}>(red = failures)</span></h2>
                            <HBar data={topRefresh} accent="var(--accent-color)" />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default PbiInsights;
