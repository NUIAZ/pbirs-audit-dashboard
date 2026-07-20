/*
 * PbiInsights — the visual "at a glance" page of the dashboard.
 *
 * What it shows (all scoped to a user-selectable day window: 30/90/180/365):
 *   - Four KPI stat cards: total report opens, distinct reports viewed,
 *     total refresh events, and failed refresh count.
 *   - "Top Reports by Opens"      — horizontal bar list (top 8).
 *   - "Refresh Outcomes"          — SVG donut of succeeded vs failed refreshes.
 *   - "Report Opens (30 days)"    — per-day column/line chart (fixed 30-day window).
 *   - "Refresh Activity (30 days)"— per-day stacked column/line chart,
 *     succeeded vs failed segments.
 *   - "Top Reports by Refresh Volume" — horizontal bars with a red overlay
 *     segment showing how many of each report's refreshes failed.
 *
 * API endpoints (all GET, all take a `days` query param):
 *   /api/pbiserver/adoption         → per-report open counts        (ReportAdoptionItem[])
 *   /api/pbiserver/refresh          → individual refresh events     (RefreshEventItem[])
 *   /api/pbiserver/refresh/summary  → per-report refresh rollup     (RefreshSummaryItem[])
 *   /api/pbiserver/adoption/daily   → opens bucketed per day        (OpensPerDayItem[])
 *   /api/app/info                   → server badge (configured host) shown next to the title
 *
 * All data ultimately comes from the Report Server database's ExecutionLog3
 * view on the backend; this component only aggregates and renders.
 *
 * Notable UX:
 *   - A day-window <select> in the header refetches everything on change.
 *   - The two per-day charts each have a Bar/Line toggle chip (independent state).
 *   - Every chart is hand-rolled with plain divs or inline SVG — there is no
 *     charting library anywhere in this app. This keeps the bundle tiny and
 *     makes the rendering fully theme-aware via CSS custom properties.
 *   - Weekend columns get a subtle background shade so weekday usage patterns
 *     (typical for business reporting) are easy to spot.
 */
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

const DAY_OPTIONS = [30, 90, 180, 365];  // choices for the header day-window selector
const DAILY_DAYS = 30;   // window for the per-day "Report Opens" / "Refresh Activity" charts
// Chart colors come from CSS custom properties so the SVG/div charts follow the
// active light/dark theme without any JS involvement.
const SUCCESS = 'var(--success)';
const FAIL = 'var(--danger)';

/** Zero-pads a number to two digits ("7" → "07") for building YYYY-MM-DD keys. */
const pad = (n: number) => String(n).padStart(2, '0');
/**
 * Converts an ISO timestamp from the API into a *local-timezone* day key
 * ("2026-07-20"). This matters: ExecutionLog3 timestamps arrive as instants,
 * and bucketing by UTC date would shift late-evening activity onto the wrong
 * calendar day for users west of UTC. Using the Date accessors (getFullYear /
 * getMonth / getDate) implicitly applies the browser's local timezone.
 */
const localDayKey = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const WD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
// The "T00:00:00" suffix (no zone) makes the Date parse in *local* time; a bare
// "YYYY-MM-DD" string would be parsed as UTC midnight and could land on the
// previous local day — which would mislabel weekdays and weekend shading.
/** Two-letter weekday label ("Mo", "Tu", …) for a local day key. */
const weekday = (dayKey: string) => { const d = new Date(dayKey + 'T00:00:00'); return isNaN(d.getTime()) ? '' : WD[d.getDay()]; };
/** True for Saturday/Sunday — drives the muted weekend column shading in DayChart. */
const isWeekend = (dayKey: string) => { const d = new Date(dayKey + 'T00:00:00'); return d.getDay() === 0 || d.getDay() === 6; };
/** Compact "7/20"-style x-axis label derived straight from the day key (no Date math). */
const mdLabel = (dayKey: string) => { const [, m, d] = dayKey.split('-'); return `${Number(m)}/${Number(d)}`; };

type ChartType = 'bar' | 'line';
// A per-day chart row: every datum at minimum carries its local day key; the
// numeric fields differ per chart, so series access them through `get`.
type DayDatum = { day: string };
// One plotted series: a display name (used in tooltips/aria labels), a CSS
// color, and an accessor that pulls this series' value out of a DayDatum.
type DaySeries = { name: string; color: string; get: (d: DayDatum) => number };

/* ── Horizontal bar list (optional muted path hint under each label) ── */
/**
 * Hand-rolled horizontal bar chart built entirely from divs — each bar is a
 * percentage-width fill inside a fixed track, so no SVG or library is needed.
 *
 * Props:
 *   data   - rows of { label, value, sub?, hint? }:
 *              value → bar length + right-aligned number
 *              sub   → optional "failures" sub-count, drawn as a second red
 *                      overlay bar from the left edge (same scale), so the red
 *                      portion visually shows what share of the total failed
 *              hint  → optional muted context (here: the report's parent
 *                      folder) shown under the label and in the tooltip —
 *                      useful when two reports share a name in different folders
 *   accent - CSS color for the primary fill (theme variable).
 *
 * Scaling: all widths are relative to the largest `value` in the list; the
 * Math.max(1, ...) guard avoids division by zero when every value is 0.
 */
function HBar({ data, accent }: { data: { label: string; value: number; sub?: number; hint?: string }[]; accent: string }) {
    const max = Math.max(1, ...data.map(d => d.value));
    if (data.length === 0) return <p className="text-muted">No data.</p>;  // empty state (e.g. server not configured)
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
                        {/* Failure overlay: absolutely positioned on the same track, so its
                            width reads as "this many of the total were failures". */}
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
/**
 * Two-slice donut chart (succeeded vs failed refreshes) drawn with two SVG
 * circles — the classic stroke-dasharray trick, no path math required:
 *
 *   1. The bottom circle is stroked fully in the "failed" color and acts as
 *      the background ring (faded to 15% opacity when there's no data at all,
 *      so an empty donut still renders as a ghost ring).
 *   2. The top circle is stroked in the "success" color with
 *      strokeDasharray = `${circumference * successFraction} ${circumference}`,
 *      i.e. "draw this much arc, then leave a gap at least one full
 *      circumference long" — which paints exactly the success share and lets
 *      the failed color show through for the rest.
 *   3. SVG strokes start at the 3-o'clock point; the rotate(-90°) transform
 *      and the quarter-circumference strokeDashoffset together shift where
 *      the visible arc begins on the ring (dashoffset slides the dash
 *      pattern along the path; the rotation turns the whole circle).
 *
 * The percentage + word "success" are plain <text> elements centered in the
 * hole. A screen-reader-friendly aria-label carries the same numbers, and a
 * color-dot legend below shows the absolute counts.
 *
 * Props: `success` / `failed` are raw event counts; `size` is the rendered
 * square in px (ring thickness scales at 14% of it).
 */
function Donut({ success, failed, size = 130 }: { success: number; failed: number; size?: number }) {
    const total = success + failed;
    // r is pulled in by half the stroke width so the ring's outer edge stays inside the viewBox.
    const stroke = size * 0.14, r = (size - stroke) / 2, c = 2 * Math.PI * r;
    const frac = total ? success / total : 0;    // success share, 0..1
    const pct = total ? Math.round(frac * 100) : 0;
    return (
        <div className="donut-wrap">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
                aria-label={`Refresh outcomes: ${pct}% success — ${success.toLocaleString()} succeeded, ${failed.toLocaleString()} failed`}>
                {/* Background ring = the "failed" slice (everything the success arc doesn't cover). */}
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={FAIL} strokeWidth={stroke} opacity={total ? 1 : 0.15} />
                {/* Foreground arc = the "success" slice via stroke-dasharray. */}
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
/**
 * The workhorse time-series chart: renders one column (or line point) per day
 * for one or more series, in either of two modes chosen by the `type` prop:
 *
 *   'bar'  — a flexbox row of columns; each column stacks its series segments
 *            vertically (pure divs, no SVG).
 *   'line' — delegates to <LineChart>, one polyline per series.
 *
 * Props:
 *   data   - one DayDatum per calendar day, oldest → newest (callers pre-fill
 *            gaps with zero rows so the x-axis is a continuous calendar).
 *   series - the series to plot (1 for opens; 2 for succeeded/failed refreshes).
 *   type   - current chart mode (controlled by the ChartTypeChip in the panel title).
 *   unit   - noun for the summary line under the chart ("opens", "refreshes").
 *
 * Scaling — the y-axis max deliberately differs by mode:
 *   bar  → max of the per-day *sums*, because stacked segments occupy the
 *          combined height (a day's bar height = sum of its series).
 *   line → max of any *individual* series value, because lines are drawn
 *          independently, not stacked; using the summed max would squash them.
 *   Math.max(1, ...) keeps the divisor non-zero on an all-zero window.
 *
 * Stacked-bar math: each segment's height is (value / max) * 100 as a
 * percentage of the shared bar height; the bar is a bottom-anchored column
 * flexbox (justify-content: flex-end), so segments pile up from the baseline
 * in DOM order. The series array is reversed before rendering so the *first*
 * series (e.g. "succeeded") is last in the DOM and therefore ends up as the
 * bottom segment of the stack, with "failed" sitting on top of it.
 *
 * Density: with more than 16 days ("dense" mode — true for the 30-day usage
 * here) the per-column value and weekday captions are dropped and only every
 * `step`-th date label is drawn (~10 labels total) so nothing overlaps.
 * Weekend columns get an `is-weekend` class for the muted background shade.
 * Native `title` tooltips carry the exact per-day numbers in both modes.
 */
function DayChart({ data, series, type, unit }: { data: DayDatum[]; series: DaySeries[]; type: ChartType; unit: string }) {
    const n = data.length;
    const dense = n > 16;                                   // 30-day view: thin out per-column chrome
    const step = Math.max(1, Math.ceil(n / 10));            // ~10 x-axis labels
    const sums = data.map(d => series.reduce((s, ser) => s + ser.get(d), 0));   // per-day totals (all series)
    const lineMax = Math.max(1, ...data.flatMap(d => series.map(s => s.get(d))));
    const max = type === 'line' ? lineMax : Math.max(1, ...sums);   // see scaling note above
    const total = sums.reduce((a, b) => a + b, 0);
    const peak = Math.max(0, ...sums);
    // Tooltip text shared by both modes, e.g. "2026-07-20: 12 succeeded, 1 failed".
    const tip = (d: DayDatum) => `${d.day}: ${series.map(s => `${s.get(d)} ${s.name}`).join(', ')}`;

    return (
        <>
            {type === 'bar' ? (
                <div className={`colchart${dense ? ' is-dense' : ''}`}>
                    {data.map((d, i) => (
                        <div className={`colchart-col${isWeekend(d.day) ? ' is-weekend' : ''}`} key={i} title={tip(d)}>
                            {/* Total above each bar — only when there's room (non-dense). */}
                            {!dense && <div className="colchart-val">{sums[i] > 0 ? sums[i] : ''}</div>}
                            <div className="colchart-barwrap">
                                <div className="colchart-bar">
                                    {/* Reverse so series[0] lands last in the DOM = bottom of the stack. */}
                                    {[...series].reverse().map((s, k) => {
                                        const v = s.get(d);
                                        return v > 0 ? <div key={k} className="colchart-seg" style={{ height: `${(v / max) * 100}%`, background: s.color }} /> : null;
                                    })}
                                    {/* Zero days still get a tiny tick so the day visibly exists. */}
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
            {/* One-line footer with the window total and busiest day. */}
            <div className="chart-summary">{total.toLocaleString()} {unit} over {n} days · peak {peak.toLocaleString()}/day</div>
        </>
    );
}

/* ── Line variant for DayChart (crisp strokes via non-scaling-stroke; single series gets a soft area) ── */
/**
 * Hand-rolled SVG line chart used when DayChart is toggled to 'line' mode.
 *
 * Coordinate system: a fixed 720x200 viewBox with preserveAspectRatio="none",
 * so the SVG stretches to fill whatever width the panel gives it. Stretching
 * would normally distort stroke widths, which is why every stroked element
 * uses vectorEffect="non-scaling-stroke" — lines stay a crisp 2px on screen
 * regardless of how the viewBox is scaled.
 *
 * Layout math:
 *   xAt(i) spreads the n days evenly across the inner width (a single lone
 *          point is centered rather than dividing by n-1 = 0).
 *   yAt(v) maps a value onto the inner height, inverted because SVG y grows
 *          downward (0 = top).
 *   `max` is supplied by DayChart (per-series max in line mode — see there).
 *
 * Rendering per series: one <polyline> through all day points. When there is
 * only a single series, a translucent <polygon> closed down to the baseline
 * is drawn underneath as a soft "area" fill; with multiple series the areas
 * would overlap and muddy each other, so they're skipped.
 *
 * Tooltips: an invisible full-height <rect> is laid over each day's column of
 * the chart, carrying a <title> with that day's exact numbers — hovering
 * anywhere in a day's vertical slice shows its tooltip, which is far easier
 * to hit than the line itself.
 *
 * Axis labels are minimal by design: just the first and last date under the
 * chart (the bar mode carries the denser labeling).
 */
function LineChart({ data, series, max, tip }: { data: DayDatum[]; series: DaySeries[]; max: number; tip: (d: DayDatum) => string }) {
    const W = 720, H = 200, padX = 10, padTop = 14, padBottom = 10;
    const innerW = W - padX * 2, innerH = H - padTop - padBottom;
    const n = data.length;
    const baseY = padTop + innerH;   // y of the baseline (value 0)
    const xAt = (i: number) => padX + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
    const yAt = (v: number) => padTop + innerH - (v / max) * innerH;
    const colW = innerW / Math.max(1, n);   // width of each invisible hover slice
    return (
        <>
            <svg className="linechart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
                aria-label={`Trend over ${n} days: ${series.map(s => `${s.name} totalling ${data.reduce((t, d) => t + s.get(d), 0).toLocaleString()}`).join('; ')}`}>
                {/* Baseline (x-axis). */}
                <line className="lc-axis" x1={padX} y1={baseY} x2={W - padX} y2={baseY} vectorEffect="non-scaling-stroke" />
                {series.map((s, si) => {
                    const pts = data.map((d, i) => `${xAt(i).toFixed(1)},${yAt(s.get(d)).toFixed(1)}`).join(' ');
                    return (
                        <g key={si}>
                            {/* Soft area fill under the line — single-series charts only. */}
                            {series.length === 1 && <polygon points={`${padX},${baseY} ${pts} ${W - padX},${baseY}`} fill={s.color} opacity={0.12} />}
                            <polyline points={pts} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                        </g>
                    );
                })}
                {/* Invisible per-day hover targets with native-tooltip <title>s. */}
                {data.map((d, i) => (
                    <rect key={i} x={(xAt(i) - colW / 2).toFixed(1)} y={0} width={colW.toFixed(1)} height={H} fill="transparent"><title>{tip(d)}</title></rect>
                ))}
            </svg>
            {/* First / last date only — deliberately sparse labeling for the line view. */}
            {n > 0 && <div className="lc-dates"><span>{mdLabel(data[0].day)}</span><span>{mdLabel(data[n - 1].day)}</span></div>}
        </>
    );
}

/* ── Bar / Line toggle chip ── */
/**
 * Small segmented control rendered in a panel title: two buttons ("Bar" /
 * "Line") that switch a DayChart's mode. Fully controlled — the active value
 * and change handler live in the parent, so each chart on the page keeps its
 * own independent toggle state.
 */
function ChartTypeChip({ value, onChange }: { value: ChartType; onChange: (t: ChartType) => void }) {
    return (
        <div className="chart-chip" role="group" aria-label="Chart type">
            <button type="button" className={value === 'bar' ? 'is-active' : ''} onClick={() => onChange('bar')} title="Bar chart"><i className="bi bi-bar-chart-fill" /> Bar</button>
            <button type="button" className={value === 'line' ? 'is-active' : ''} onClick={() => onChange('line')} title="Line chart"><i className="bi bi-graph-up" /> Line</button>
        </div>
    );
}

/**
 * Insights page component. Owns the day-window selector, fetches all four
 * datasets in parallel whenever the window changes, and derives every chart's
 * data via useMemo so the (fairly heavy) sorting/bucketing only reruns when
 * its source array actually changes — not on every render (e.g. a chart-type
 * toggle re-render costs nothing).
 */
const PbiInsights = () => {
    const [days, setDays] = useState(90);          // selected window for the KPI cards + "top" charts
    const [loading, setLoading] = useState(true);
    const [adoption, setAdoption] = useState<ReportAdoptionItem[]>([]);       // per-report open counts
    const [events, setEvents] = useState<RefreshEventItem[]>([]);             // individual refresh events
    const [summary, setSummary] = useState<RefreshSummaryItem[]>([]);         // per-report refresh rollups
    const [opensDaily, setOpensDaily] = useState<OpensPerDayItem[]>([]);      // opens bucketed per day (server-side)
    const [appInfo, setAppInfo] = useState<AppInfo | null>(null);             // for the "connected server" badge
    // Each per-day chart keeps its own bar/line toggle.
    const [opensChart, setOpensChart] = useState<ChartType>('bar');
    const [refreshChart, setRefreshChart] = useState<ChartType>('bar');

    useEffect(() => { getAppInfo().then(setAppInfo); }, []);

    // Refetch everything whenever the day window changes. The four calls run
    // in parallel; the `active` flag is a cancellation guard so a slow
    // response from a *previous* window can't overwrite the state after the
    // user has already switched (classic stale-closure race fix).
    useEffect(() => {
        let active = true;
        setLoading(true);
        Promise.all([getAdoption(days), getRefreshEvents(days, false), getRefreshSummary(days), getOpensPerDay(days)])
            .then(([a, e, s, o]) => { if (!active) return; setAdoption(a); setEvents(e); setSummary(s); setOpensDaily(o); setLoading(false); });
        return () => { active = false; };
    }, [days]);

    // Top 8 reports by open count, mapped into HBar's row shape. shortName()
    // trims noisy display names; parentFolder() supplies the muted path hint
    // so same-named reports in different folders stay distinguishable.
    // Spread-before-sort avoids mutating the state array in place.
    const topOpens = useMemo(() =>
        [...adoption].sort((a, b) => b.reportOpens - a.reportOpens).slice(0, 8)
            .map(a => ({ label: shortName(a.reportName, a.itemPath), value: a.reportOpens, hint: parentFolder(a.itemPath) })), [adoption]);

    // Top 8 reports by refresh volume; `sub` carries the failure count, which
    // HBar overlays as a red bar on the same scale.
    const topRefresh = useMemo(() =>
        [...summary].sort((a, b) => b.refreshCount - a.refreshCount).slice(0, 8)
            .map(s => ({ label: shortName(s.reportName, s.itemPath), value: s.refreshCount, sub: s.failedCount, hint: parentFolder(s.itemPath) })), [summary]);

    // Donut inputs. 'rsSuccess' is the literal Status value ExecutionLog3
    // records for a successful operation (Report Server status strings are
    // all "rs"-prefixed, e.g. rsProcessingError); anything else counts as a
    // failure rather than enumerating every possible error code.
    const outcomes = useMemo(() => {
        const success = events.filter(e => e.status === 'rsSuccess').length;
        return { success, failed: events.length - success };
    }, [events]);

    // Refresh activity bucketed per local calendar day for the stacked chart.
    // Two-step approach:
    //   1. Pre-seed the map with an entry for each of the last DAILY_DAYS
    //      days (today inclusive) so days with zero refreshes still appear —
    //      the x-axis must be a continuous calendar, not just days with data.
    //   2. Walk the raw events, convert each start time to its local day key,
    //      and increment that day's success/failed counter. Events outside
    //      the seeded window (the API returns up to `days`, often more than
    //      30) simply miss the map and are ignored.
    // `keys` preserves oldest→newest order for rendering.
    const perDay = useMemo(() => {
        const map = new Map<string, { success: number; failed: number }>();
        const today = new Date(); today.setHours(0, 0, 0, 0);   // local midnight, avoids time-of-day drift
        const keys: string[] = [];
        for (let i = DAILY_DAYS - 1; i >= 0; i--) {
            const d = new Date(today); d.setDate(d.getDate() - i);   // setDate handles month/year rollover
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

    // Report opens per day. The API already buckets these server-side, but
    // its `day` values are ISO date strings that still need normalizing into
    // this chart's local day-key format, and days with no opens are absent
    // from the response — so this mirrors perDay's "generate the full 30-day
    // calendar, look up each day, default to zero" pattern.
    const opensByDay = useMemo(() => {
        const map = new Map<string, number>();
        opensDaily.forEach(o => map.set(localDayKey(o.day), o.opens));
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const out: { day: string; opens: number }[] = [];
        for (let i = DAILY_DAYS - 1; i >= 0; i--) {
            const d = new Date(today); d.setDate(d.getDate() - i);
            const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            out.push({ day: key, opens: map.get(key) ?? 0 });   // missing day = zero opens
        }
        return out;
    }, [opensDaily]);

    // KPI: grand total of opens across all reports in the window.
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
                {/* Day-window selector — changing it triggers the refetch effect above. */}
                <select className="filter-select days-select" value={days} onChange={e => setDays(Number(e.target.value))} title="Time window for the metrics on this page">
                    {DAY_OPTIONS.map(d => <option key={d} value={d}>Last {d} days</option>)}
                </select>
            </div>

            {/* Single loading state covers all four parallel fetches (Promise.all). */}
            {loading ? (
                <LoadingSpinner label="Crunching audit data..." />
            ) : (
                <>
                    {/* KPI stat cards for the selected window. */}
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
