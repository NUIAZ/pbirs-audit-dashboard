/*
 * SpotlightTour.tsx — a small, dependency-free guided feature tour.
 *
 * The tour dims the whole app and "spotlights" one UI element at a time by
 * drawing a rounded cutout around it (a fixed-position div whose enormous
 * box-shadow darkens everything else — see .tour-spotlight in help.css),
 * with a floating card next to it explaining what the element does.
 *
 * How it is used (see App.tsx):
 *   - On the very first visit the tour starts automatically; App records
 *     completion in localStorage so it never auto-runs again.
 *   - It can be relaunched at any time from the Help panel (HelpPanel.tsx),
 *     which the "?" button in the header opens.
 *
 * Steps are declarative (TOUR_STEPS below): each names a CSS selector to
 * highlight and, optionally, the route it lives on — the engine navigates
 * there first and polls briefly for the element, because pages are
 * lazy-loaded and render after a data fetch. A step whose element never
 * appears (e.g. hidden on mobile) is skipped instead of blocking the tour.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './help.css';

/** One stop on the tour. */
export interface TourStep {
    /** CSS selector of the element to spotlight. Omit for a centered card with no spotlight (e.g. the welcome step). */
    target?: string;
    /** Route the element lives on; the engine navigates there before searching. Omit for always-visible chrome (header/sidebar). */
    route?: string;
    title: string;
    body: string;
}

/**
 * The default tour, in order: welcome → navigation → time window → theming →
 * where help lives → and finally the Settings form, so a first-time user ends
 * exactly where they need to act (connecting their report server).
 */
export const TOUR_STEPS: TourStep[] = [
    {
        title: 'Welcome to PBIRS Audit Dashboard',
        body: 'This quick tour points out the handful of things worth knowing. Use the buttons or arrow keys to move around — Esc leaves the tour at any time.',
    },
    {
        target: '.sidebar-nav',
        title: 'Three views of your server',
        body: 'Insights is the at-a-glance overview. Report Adoption shows who opens what — double-click any report for a per-user breakdown. Refresh History tracks dataset refresh health.',
    },
    {
        target: '.days-select',
        route: '/',
        title: 'Pick a time window',
        body: 'Every metric on the page follows this selector (30–365 days). Note the server only keeps as much history as its ExecutionLogDaysKept setting allows — 60 days by default.',
    },
    {
        target: '[aria-label="Theme"]',
        title: 'Make it yours',
        body: 'Nine accent themes including dark mode — applied instantly and remembered in this browser. The logo in the corner is yours too: upload one under Settings → Company Logo.',
    },
    {
        target: '[data-tour="help"]',
        title: 'Help lives here',
        body: 'Reopen the quick-reference guide or run this tour again anytime from the help button.',
    },
    {
        target: '[data-tour="settings-form"]',
        route: '/settings',
        title: 'Connect your report server',
        body: 'First stop on a new install: enter the SQL Server that hosts your ReportServer catalog database (not the web portal URL), then Test Connection and Save. A read-only login is all the app needs.',
    },
];

// Spotlight padding around the target, and card layout constants used by the
// placement math below.
const PAD = 8;
const CARD_W = 340;
const CARD_H_EST = 210;   // rough card height; only used to choose above vs below
const GAP = 14;           // gap between spotlight and card
const EDGE = 12;          // minimum distance from the viewport edge
const FIND_TIMEOUT_MS = 3000;
const FIND_INTERVAL_MS = 100;

interface SpotlightTourProps {
    steps: TourStep[];
    /** Called when the tour ends for any reason (finished, skipped, Esc). */
    onClose: () => void;
}

/**
 * The tour engine/overlay. Mounted only while the tour is active; unmounting
 * it removes every listener and overlay element.
 */
const SpotlightTour = ({ steps, onClose }: SpotlightTourProps) => {
    const [index, setIndex] = useState(0);
    // Viewport rect of the current target (null = none found yet / welcome step).
    const [rect, setRect] = useState<DOMRect | null>(null);
    // Whether the current step is ready to display its card (element located,
    // or the step has no target). Prevents the card flashing at a stale
    // position while a lazy page is still loading.
    const [ready, setReady] = useState(false);
    // The live element, kept so resize/scroll can re-measure it.
    const targetRef = useRef<Element | null>(null);
    const navigate = useNavigate();

    const step = steps[index];
    const isLast = index === steps.length - 1;

    const next = () => (isLast ? onClose() : setIndex(i => i + 1));
    const back = () => setIndex(i => Math.max(0, i - 1));

    // Locate the step's element: navigate to its route if needed, then poll
    // until the element exists and is actually visible (lazy chunks + data
    // fetches mean it can appear a moment after navigation). If it never
    // shows up (e.g. hidden at this screen size), skip the step.
    useEffect(() => {
        setReady(false);
        setRect(null);
        targetRef.current = null;

        if (step.route && window.location.pathname !== step.route) navigate(step.route);
        if (!step.target) { setReady(true); return; }

        let elapsed = 0;
        const timer = window.setInterval(() => {
            const el = document.querySelector(step.target!);
            const r = el?.getBoundingClientRect();
            const visible = !!el && !!r && r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth;
            if (visible) {
                window.clearInterval(timer);
                targetRef.current = el!;
                // Bring off-screen targets into view before measuring.
                (el as HTMLElement).scrollIntoView({ block: 'center', inline: 'nearest' });
                setRect(el!.getBoundingClientRect());
                setReady(true);
            } else if ((elapsed += FIND_INTERVAL_MS) >= FIND_TIMEOUT_MS) {
                window.clearInterval(timer);
                if (isLast) onClose(); else setIndex(i => i + 1);
            }
        }, FIND_INTERVAL_MS);
        return () => window.clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [index]);

    // Keep the spotlight glued to the target through resizes and scrolling
    // (capture-phase scroll listener catches scrolls inside .main-content too).
    useEffect(() => {
        const update = () => { if (targetRef.current) setRect(targetRef.current.getBoundingClientRect()); };
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        return () => {
            window.removeEventListener('resize', update);
            window.removeEventListener('scroll', update, true);
        };
    }, []);

    // Keyboard navigation. Re-registered each render so next/back close over
    // the current index.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowRight') next();
            else if (e.key === 'ArrowLeft') back();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    // Card placement: below the spotlight when there is room, otherwise above;
    // horizontally aligned with the target but clamped inside the viewport.
    let cardStyle: React.CSSProperties | undefined;
    if (rect) {
        const roomBelow = window.innerHeight - rect.bottom;
        const top = roomBelow > CARD_H_EST + GAP
            ? rect.bottom + PAD + GAP
            : Math.max(EDGE, rect.top - PAD - CARD_H_EST - GAP);
        const left = Math.min(Math.max(EDGE, rect.left), window.innerWidth - CARD_W - EDGE);
        cardStyle = { top, left, width: CARD_W };
    }

    return (
        <div className="tour-root">
            {/* Spotlight cutout when a target is measured; plain dim otherwise
                (welcome step, or while a target is still being located). */}
            {rect ? (
                <div
                    className="tour-spotlight"
                    style={{ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
                />
            ) : (
                <div className="tour-dim" />
            )}

            {ready && (
                <div className={`tour-card${rect ? '' : ' tour-card-centered'}`} style={cardStyle} role="dialog" aria-label={step.title}>
                    <div className="tour-title"><i className="bi bi-stars" /> {step.title}</div>
                    <div className="tour-body">{step.body}</div>
                    <div className="tour-dots" aria-hidden="true">
                        {steps.map((_, i) => <span key={i} className={`tour-dot${i === index ? ' active' : ''}`} />)}
                    </div>
                    <div className="tour-footer">
                        <button type="button" className="tour-skip" onClick={onClose}>Skip tour</button>
                        {index > 0 && <button type="button" className="btn-ghost btn-sm" onClick={back}>Back</button>}
                        <button type="button" className="btn-primary btn-sm" onClick={next}>{isLast ? 'Done' : 'Next'}</button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SpotlightTour;
