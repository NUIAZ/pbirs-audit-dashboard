import { useState } from 'react';
import { Container, Navbar } from 'react-bootstrap';
import { useTheme, THEMES } from '../ThemeContext/ThemeContext';
import logo from '../../assets/logo.svg';
import './Header.css';

interface HeaderProps {
    onMenuClick: () => void;
}

const Header = ({ onMenuClick }: HeaderProps) => {
    const { theme, setTheme } = useTheme();
    const [showThemes, setShowThemes] = useState(false);

    return (
        <>
            <Navbar data-bs-theme="dark" className="app-navbar">
                <Container fluid className="d-flex align-items-center gap-2">
                    <div className="nav-left">
                        <button className="nav-hamburger d-lg-none" onClick={onMenuClick} aria-label="Open menu">
                            <i className="bi bi-list" />
                        </button>
                        <span className="nav-app-title">PBIRS Audit Dashboard</span>
                    </div>

                    <div className="nav-right">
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

                        {/* Replace client/src/assets/logo.svg with your own logo. */}
                        <img src={logo} alt="Logo" className="nav-logo" />
                    </div>
                </Container>
            </Navbar>

            {showThemes && (
                <>
                    <div className="panel-overlay" onClick={() => setShowThemes(false)} />
                    <div className="theme-panel" role="dialog" aria-label="Theme picker">
                        <div className="theme-panel-header">
                            <i className="bi bi-palette" /> Theme
                        </div>
                        <div className="theme-panel-body">
                            <div className="theme-swatch-grid">
                                {THEMES.map(t => (
                                    <button
                                        key={t.key}
                                        className={`theme-swatch-btn${theme.key === t.key ? ' selected' : ''}`}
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
