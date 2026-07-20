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
import React, { Suspense, useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import Header from './Components/Layout/Header';
import Sidebar from './Components/Layout/Sidebar';
import HelpPanel from './Components/Help/HelpPanel';
import { BrandingProvider } from './Components/Branding/BrandingContext';
import SpotlightTour, { TOUR_STEPS } from './Components/Help/SpotlightTour';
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
/** localStorage flag that marks the spotlight tour as already seen, so it only auto-runs on the very first visit. */
const TOUR_SEEN_KEY = 'help-tour-seen';

function App() {
    // Mobile-only drawer state: Header opens it, Sidebar closes it.
    const [sidebarOpen, setSidebarOpen] = useState(false);
    // Help modal (opened by the Header's "?" button) and the spotlight tour.
    // The two are mutually exclusive: starting the tour closes the modal.
    const [helpOpen, setHelpOpen] = useState(false);
    const [tourActive, setTourActive] = useState(false);

    // First-visit onboarding: auto-start the tour once, after a short delay so
    // the initial page has rendered something to point at. Completing or
    // skipping it sets TOUR_SEEN_KEY, so it never auto-runs again — but it can
    // always be relaunched from the Help panel.
    useEffect(() => {
        if (localStorage.getItem(TOUR_SEEN_KEY)) return;
        const timer = window.setTimeout(() => setTourActive(true), 900);
        return () => window.clearTimeout(timer);
    }, []);

    /** Ends the tour (finished or skipped) and remembers that it has been seen. */
    const endTour = () => {
        localStorage.setItem(TOUR_SEEN_KEY, 'true');
        setTourActive(false);
    };

    return (
        <ThemeProvider>
            <ToastProvider>
                <BrandingProvider>
                    <div className="app-container">
                        <Header onMenuClick={() => setSidebarOpen(true)} onHelpClick={() => setHelpOpen(true)} />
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

                        {/* Help modal and spotlight tour overlays (mutually exclusive). */}
                        {helpOpen && (
                            <HelpPanel
                                onClose={() => setHelpOpen(false)}
                                onStartTour={() => { setHelpOpen(false); setTourActive(true); }}
                            />
                        )}
                        {tourActive && <SpotlightTour steps={TOUR_STEPS} onClose={endTour} />}
                    </div>
                </BrandingProvider>
            </ToastProvider>
        </ThemeProvider>
    );
}

export default App;
