import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { getAppInfo, type AppInfo } from '../../services/appService';
import './Sidebar.css';

interface SidebarProps {
    isOpen: boolean;
    onClose: () => void;
}

interface NavItemDef { to: string; label: string; icon: string; end?: boolean; }

const NAV_ITEMS: NavItemDef[] = [
    { to: '/', label: 'Insights', icon: 'bi-graph-up-arrow', end: true },
    { to: '/adoption', label: 'Report Adoption', icon: 'bi-bar-chart-line' },
    { to: '/refresh', label: 'Refresh History', icon: 'bi-arrow-repeat' },
];

const Sidebar = ({ isOpen, onClose }: SidebarProps) => {
    const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar-collapsed') === 'true');
    const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
    const isCollapsedView = collapsed && !isOpen;

    useEffect(() => {
        document.documentElement.style.setProperty('--sidebar-width', collapsed ? '48px' : '220px');
    }, [collapsed]);

    useEffect(() => { getAppInfo().then(setAppInfo); }, []);

    const toggle = () => {
        const next = !collapsed;
        setCollapsed(next);
        localStorage.setItem('sidebar-collapsed', String(next));
    };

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
            {isOpen && <div className="sidebar-backdrop d-lg-none" onClick={onClose} />}

            <aside className={`sidebar${collapsed ? ' sidebar-collapsed' : ''}${isOpen ? ' sidebar-open' : ''}`}>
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
                    {!isCollapsedView && (
                        <span className="sidebar-version" title="App version">
                            {appInfo ? `v${appInfo.version}` : 'PBIRS Audit'}
                        </span>
                    )}
                    <button className="sidebar-toggle d-none d-lg-flex" onClick={toggle} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
                        <i className={`bi ${collapsed ? 'bi-chevron-right' : 'bi-chevron-left'}`} />
                    </button>
                </div>
            </aside>
        </>
    );
};

export default Sidebar;
