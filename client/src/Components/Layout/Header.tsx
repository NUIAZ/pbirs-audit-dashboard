/*
 * Header.tsx — Fixed top navigation bar, rendered once by App.tsx above the
 * sidebar/content area.
 *
 * Responsibilities:
 *   - App title and logo.
 *   - A hamburger button (visible below the `lg` breakpoint only, via
 *     Bootstrap's d-lg-none) that asks App.tsx to open the mobile sidebar
 *     drawer through the onMenuClick callback — the drawer state itself
 *     lives in App, not here.
 *   - The theme picker: a palette button that toggles a small popover panel
 *     listing every theme from ThemeContext. Picking a swatch calls
 *     setTheme(), which repaints the whole app instantly via CSS variables
 *     and persists the choice to localStorage (see ThemeContext.tsx).
 */
import { useState } from 'react';
import { Container, Navbar } from 'react-bootstrap';
import { useTheme, THEMES } from '../ThemeContext/ThemeContext';
import { useBranding } from '../Branding/BrandingContext';
import { logoUrl } from '../../services/brandingService';
import logo from '../../assets/logo.svg';
import './Header.css';

interface HeaderProps {
    /** Invoked when the mobile hamburger is tapped; App.tsx opens the sidebar drawer in response. */
    onMenuClick: () => void;
    /** Invoked when the "?" button is clicked; App.tsx opens the Help panel in response. */
    onHelpClick: () => void;
}

/**
 * Top navigation bar with the app title, mobile menu button, theme picker,
 * and logo. The theme panel's open/closed state is purely local — the chosen
 * theme itself is global state provided by ThemeContext.
 */
const Header = ({ onMenuClick, onHelpClick }: HeaderProps) => {
    const { theme, setTheme } = useTheme();
    // Custom logo + display size configured on the Settings page; null falls
    // back to the bundled default logo at its stock height.
    const { branding } = useBranding();
    // Local UI state: whether the theme picker popover is visible.
    const [showThemes, setShowThemes] = useState(false);

    return (
        <>
            {/* data-bs-theme="dark" keeps Bootstrap's own navbar text styles
                legible on the colored --nav-bg background every theme uses. */}
            <Navbar data-bs-theme="dark" className="app-navbar">
                <Container fluid className="d-flex align-items-center gap-2">
                    <div className="nav-left">
                        {/* Only rendered on small screens; desktop always shows the sidebar. */}
                        <button className="nav-hamburger d-lg-none" onClick={onMenuClick} aria-label="Open menu">
                            <i className="bi bi-list" />
                        </button>
                        <span className="nav-app-title">PBIRS Audit Dashboard</span>
                    </div>

                    <div className="nav-right">
                        {/* Opens the Help panel (quick reference + spotlight tour).
                            data-tour="help" lets the tour point back at this button. */}
                        <button
                            type="button"
                            className="nav-icon-btn"
                            aria-label="Help"
                            data-tour="help"
                            onClick={onHelpClick}
                            title="Help & tour"
                        >
                            <i className="bi bi-question-circle" style={{ fontSize: '1.15rem' }} />
                        </button>

                        <button
                            type="button"
                            className={`nav-icon-btn${showThemes ? ' active' : ''}`}
                            aria-label="Theme"
                            aria-expanded={showThemes}
                            onClick={() => setShowThemes(v => !v)}
                            title="Change theme"
                        >
                            <i className="bi bi-palette" style={{ fontSize: '1.15rem' }} />
                        </button>

                        {/* Company logo: the image uploaded on the Settings page when one
                            exists (versioned URL so saves bust the browser cache), otherwise
                            the bundled default. The configured height applies either way;
                            width follows automatically (.nav-logo sets width: auto). */}
                        <img
                            src={branding?.hasLogo ? logoUrl(branding.version) : logo}
                            alt="Logo"
                            className="nav-logo"
                            style={branding ? { height: branding.logoHeightPx } : undefined}
                        />
                    </div>
                </Container>
            </Navbar>

            {showThemes && (
                <>
                    {/* Full-screen invisible overlay: clicking anywhere outside
                        the panel dismisses it. */}
                    <div className="panel-overlay" onClick={() => setShowThemes(false)} />
                    <div className="theme-panel" role="dialog" aria-label="Theme picker">
                        <div className="theme-panel-header">
                            <i className="bi bi-palette" /> Theme
                        </div>
                        <div className="theme-panel-body">
                            <div className="theme-swatch-grid">
                                {/* One swatch per theme; the current theme gets the
                                    'selected' style. Selecting applies + persists
                                    immediately, and the panel stays open so users
                                    can preview several themes in a row. */}
                                {THEMES.map(t => (
                                    <button
                                        key={t.key}
                                        className={`theme-swatch-btn${theme.key === t.key ? ' selected' : ''}`}
                                        // Expose the theme's preview color to CSS as a custom property.
                                        style={{ ['--swatch-color' as string]: t.preview }}
                                        onClick={() => { setTheme(t.key); }}
                                    >
                                        <span className="theme-swatch-circle" style={{ background: t.preview }} />
                                        <span className="theme-swatch-name">{t.name}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </>
            )}
        </>
    );
};

export default Header;
