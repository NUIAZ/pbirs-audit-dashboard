/*
 * App.tsx — Root component: global providers, page layout, and routing.
 *
 * Composition (outermost first):
 *   ThemeProvider  → applies the selected color theme as CSS variables and
 *                    persists the choice (see Components/ThemeContext).
 *   ToastProvider  → exposes useToast() so any page can pop a notification
 *                    (see Components/Toast).
 *   Layout         → a fixed Header across the top, a Sidebar down the left,
 *                    and a scrollable main-content area for the active route.
 *
 * Routing: each page component is lazy-loaded with React.lazy so its code is
 * split into a separate chunk and only downloaded when the user first visits
 * that route. <Suspense> shows the shared LoadingSpinner while a chunk loads.
 *
 * Route map (mirrors the links rendered by Sidebar.tsx):
 *   /          → PbiInsights     (overview dashboard: KPIs, charts, top reports)
 *   /adoption  → ReportAdoption  (per-report open counts and per-user drilldown)
 *   /refresh   → RefreshHistory  (data refresh events and per-report summary)
 *   /settings  → Settings        (report server connection configuration)
 *   *          → NotFound        (catch-all for unknown URLs)
 */
import React, { Suspense, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import Header from './Components/Layout/Header';
import Sidebar from './Components/Layout/Sidebar';
import LoadingSpinner from './Components/Shared/LoadingSpinner';
import { ToastProvider } from './Components/Toast/Toast';
import { ThemeProvider } from './Components/ThemeContext/ThemeContext';
import './App.css';
import './styles/shared.css';

/* ── Lazy-loaded routes ──
 * Each import() below becomes its own JS chunk in the production build, so
 * the initial page load only ships the shell (header/sidebar/providers). */
const PbiInsights = React.lazy(() => import('./Components/PbiServer/PbiInsights'));
const ReportAdoption = React.lazy(() => import('./Components/PbiServer/ReportAdoption'));
const RefreshHistory = React.lazy(() => import('./Components/PbiServer/RefreshHistory'));
const Settings = React.lazy(() => import('./Components/Settings/Settings'));

/** Friendly 404 screen rendered by the catch-all `*` route. */
const NotFound = () => (
    <div style={{ padding: 40, textAlign: 'center' }}>
        <i className="bi bi-signpost-split" style={{ fontSize: '3rem', color: 'var(--card-border)' }} />
        <h3 style={{ color: 'var(--text-primary)', marginTop: 16 }}>Page Not Found</h3>
        <p style={{ color: 'var(--text-secondary)' }}>The page you're looking for doesn't exist.</p>
    </div>
);

/**
 * Root component. Owns a single piece of state: whether the mobile sidebar
 * drawer is open. On desktop the sidebar is always visible (and can merely be
 * collapsed to icons — that state lives inside Sidebar itself); on small
 * screens the sidebar becomes an overlay drawer opened by the Header's
 * hamburger button and closed by tapping the backdrop, the close button, or
 * any nav link.
 */
function App() {
    // Mobile-only drawer state: Header opens it, Sidebar closes it.
    const [sidebarOpen, setSidebarOpen] = useState(false);

    return (
        <ThemeProvider>
            <ToastProvider>
                <div className="app-container">
                    <Header onMenuClick={() => setSidebarOpen(true)} />
                    <div className="app-body">
                        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
                        <div className="main-content">
                            {/* Fallback shows while a lazy route chunk downloads. */}
                            <Suspense fallback={<LoadingSpinner />}>
                                <Routes>
                                    <Route path="/" element={<PbiInsights />} />
                                    <Route path="/adoption" element={<ReportAdoption />} />
                                    <Route path="/refresh" element={<RefreshHistory />} />
                                    <Route path="/settings" element={<Settings />} />
                                    <Route path="*" element={<NotFound />} />
                                </Routes>
                            </Suspense>
                        </div>
                    </div>
                </div>
            </ToastProvider>
        </ThemeProvider>
    );
}

export default App;
