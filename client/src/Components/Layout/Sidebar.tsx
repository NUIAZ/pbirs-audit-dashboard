/*
 * Sidebar.tsx — Left navigation, rendered once by App.tsx.
 *
 * The nav links mirror the routes declared in App.tsx (Insights, Report
 * Adoption, Refresh History, plus Settings in its own "Configuration"
 * section). The footer shows the backend version fetched via
 * appService.getAppInfo().
 *
 * The sidebar has two independent display modes:
 *
 *   1. Desktop collapse (≥ lg breakpoint): the user can shrink the sidebar to
 *      an icon-only 48px rail with the chevron button. This preference is
 *      persisted in localStorage ('sidebar-collapsed') so it survives
 *      reloads, and the current width is published as the --sidebar-width
 *      CSS variable so the rest of the layout (main content margin) can
 *      follow along purely in CSS.
 *
 *   2. Mobile drawer (< lg breakpoint): the sidebar is hidden until the
 *      Header's hamburger sets `isOpen`, at which point it slides in as an
 *      overlay with a click-to-dismiss backdrop. That open/close state is
 *      owned by App.tsx and passed down as props.
 *
 * Note the interaction between the two: while the mobile drawer is open,
 * labels are always shown even if the desktop "collapsed" preference is on
 * (see isCollapsedView below) — an icon-only overlay drawer would be
 * unusable on a phone.
 */
import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { getAppInfo, type AppInfo } from '../../services/appService';
import './Sidebar.css';

interface SidebarProps {
    /** Mobile drawer visibility — owned by App.tsx, toggled by the Header hamburger. */
    isOpen: boolean;
    /** Closes the mobile drawer (backdrop click, close button, or navigating). */
    onClose: () => void;
}

/** Declarative description of one nav link. */
interface NavItemDef {
    /** Route path, matching a <Route> in App.tsx. */
    to: string;
    label: string;
    /** Bootstrap Icons class suffix, e.g. 'bi-graph-up-arrow'. */
    icon: string;
    /** When true, NavLink only highlights on an exact match — needed for '/' so it isn't "active" on every route. */
    end?: boolean;
}

// Main "PBI Server" section links; Settings is rendered separately below
// under its own "Configuration" heading.
const NAV_ITEMS: NavItemDef[] = [
    { to: '/', label: 'Insights', icon: 'bi-graph-up-arrow', end: true },
    { to: '/adoption', label: 'Report Adoption', icon: 'bi-bar-chart-line' },
    { to: '/refresh', label: 'Refresh History', icon: 'bi-arrow-repeat' },
];

/**
 * Left navigation sidebar. Handles both the persisted desktop collapse state
 * and the transient mobile drawer state (the latter controlled by App.tsx).
 */
const Sidebar = ({ isOpen, onClose }: SidebarProps) => {
    // Desktop collapse preference, lazily initialized from localStorage so the
    // very first render already uses the saved width (no flicker).
    const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar-collapsed') === 'true');
    const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
    // Effective "icon-only" view: collapsed on desktop, but never while the
    // mobile drawer is open — the drawer always shows full labels.
    const isCollapsedView = collapsed && !isOpen;

    // Publish the sidebar width as a CSS variable so layout CSS elsewhere
    // (e.g. the main content offset) tracks collapse without any JS coupling.
    useEffect(() => {
        document.documentElement.style.setProperty('--sidebar-width', collapsed ? '48px' : '220px');
    }, [collapsed]);

    // Fetch app metadata once for the version label in the footer.
    // getAppInfo() returns null on failure, in which case the label simply
    // falls back to the app name.
    useEffect(() => { getAppInfo().then(setAppInfo); }, []);

    /** Flips the desktop collapse state and persists the new preference. */
    const toggle = () => {
        const next = !collapsed;
        setCollapsed(next);
        localStorage.setItem('sidebar-collapsed', String(next));
    };

    // Shared renderer for a nav link. In icon-only mode the label is dropped
    // and moved into a hover tooltip (title). Clicking any link closes the
    // mobile drawer via onClose (a no-op on desktop where the drawer is closed).
    const renderItem = (item: NavItemDef) => (
        <li key={item.to}>
            <NavLink to={item.to} end={item.end} title={isCollapsedView ? item.label : undefined} onClick={onClose}>
                <span className="sidebar-icon"><i className={`bi ${item.icon}`} /></span>
                {!isCollapsedView && <span className="sidebar-label">{item.label}</span>}
            </NavLink>
        </li>
    );

    return (
        <>
            {/* Dimmed click-to-dismiss backdrop behind the mobile drawer. */}
            {isOpen && <div className="sidebar-backdrop d-lg-none" onClick={onClose} />}

            <aside className={`sidebar${collapsed ? ' sidebar-collapsed' : ''}${isOpen ? ' sidebar-open' : ''}`}>
                {/* Close button only exists in the mobile drawer. */}
                <button className="sidebar-close d-lg-none" onClick={onClose} aria-label="Close menu">
                    <i className="bi bi-x-lg" />
                </button>

                <div className="sidebar-logo-wrap">
                    <NavLink to="/" onClick={onClose} className="sidebar-brand" title="PBIRS Audit Dashboard">
                        <i className="bi bi-clipboard-data sidebar-brand-icon" />
                        {!isCollapsedView && <span className="sidebar-brand-text">PBIRS Audit</span>}
                    </NavLink>
                </div>

                <div className="sidebar-scroll">
                    {/* Section headings are hidden in icon-only mode — there is no room. */}
                    {!isCollapsedView && <div className="sidebar-section-label">PBI Server</div>}
                    <ul className="sidebar-nav">
                        {NAV_ITEMS.map(renderItem)}
                    </ul>

                    {!isCollapsedView && <div className="sidebar-section-label">Configuration</div>}
                    <ul className="sidebar-nav">
                        {renderItem({ to: '/settings', label: 'Settings', icon: 'bi-sliders' })}
                    </ul>
                </div>

                <div className="sidebar-bottom">
                    {/* Backend version (from /api/app/info); falls back to the app
                        name while loading or if the API call failed. */}
                    {!isCollapsedView && (
                        <span className="sidebar-version" title="App version">
                            {appInfo ? `v${appInfo.version}` : 'PBIRS Audit'}
                        </span>
                    )}
                    {/* Desktop-only collapse toggle (d-none d-lg-flex). */}
                    <button className="sidebar-toggle d-none d-lg-flex" onClick={toggle} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
                        <i className={`bi ${collapsed ? 'bi-chevron-right' : 'bi-chevron-left'}`} />
                    </button>
                </div>
            </aside>
        </>
    );
};

export default Sidebar;
