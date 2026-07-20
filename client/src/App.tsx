import React, { Suspense, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import Header from './Components/Layout/Header';
import Sidebar from './Components/Layout/Sidebar';
import LoadingSpinner from './Components/Shared/LoadingSpinner';
import { ToastProvider } from './Components/Toast/Toast';
import { ThemeProvider } from './Components/ThemeContext/ThemeContext';
import './App.css';
import './styles/shared.css';

/* ── Lazy-loaded routes ── */
const PbiInsights = React.lazy(() => import('./Components/PbiServer/PbiInsights'));
const ReportAdoption = React.lazy(() => import('./Components/PbiServer/ReportAdoption'));
const RefreshHistory = React.lazy(() => import('./Components/PbiServer/RefreshHistory'));
const Settings = React.lazy(() => import('./Components/Settings/Settings'));

const NotFound = () => (
    <div style={{ padding: 40, textAlign: 'center' }}>
        <i className="bi bi-signpost-split" style={{ fontSize: '3rem', color: 'var(--card-border)' }} />
        <h3 style={{ color: 'var(--text-primary)', marginTop: 16 }}>Page Not Found</h3>
        <p style={{ color: 'var(--text-secondary)' }}>The page you're looking for doesn't exist.</p>
    </div>
);

function App() {
    const [sidebarOpen, setSidebarOpen] = useState(false);

    return (
        <ThemeProvider>
            <ToastProvider>
                <div className="app-container">
                    <Header onMenuClick={() => setSidebarOpen(true)} />
                    <div className="app-body">
                        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
                        <div className="main-content">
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
