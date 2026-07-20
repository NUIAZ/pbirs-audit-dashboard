/*
 * main.tsx — Application entry point.
 *
 * This is the file Vite loads first (referenced from index.html). It mounts
 * the React tree into the <div id="root"> element and wires up the two
 * app-wide pieces that must wrap everything else:
 *
 *   - <React.StrictMode>: development-only checks (double-invoked effects,
 *     deprecation warnings). It renders nothing in production builds.
 *   - <BrowserRouter>: enables client-side routing for the <Routes> defined
 *     in App.tsx. The `future` flags opt in to React Router v7 behaviors
 *     (relative splat path resolution and wrapping state updates in
 *     React.startTransition) so the eventual v7 upgrade is warning-free.
 *
 * Global stylesheets are imported here once so they apply everywhere:
 * Bootstrap's CSS and icon font, then index.css for base overrides.
 * Per-component styles (App.css, Header.css, ...) are imported by the
 * components that own them.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import './index.css';

// The non-null assertion (!) is safe: index.html always contains #root.
ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <BrowserRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
            <App />
        </BrowserRouter>
    </React.StrictMode>
);
