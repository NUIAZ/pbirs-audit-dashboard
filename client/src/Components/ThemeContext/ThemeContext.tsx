/**
 * Runtime theming via CSS custom properties. The selected theme key is
 * persisted to localStorage ('pbirs-theme') and applied to <html> / <body> on
 * load and on change.
 */
import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';

export interface ThemeDef {
    key: string;
    name: string;
    preview: string;
    vars: Record<string, string>;
}

export const THEMES: ThemeDef[] = [
    {
        key: 'light', name: 'Light', preview: '#01579A',
        vars: {
            '--bg-primary': '#f0f2f5', '--bg-secondary': '#ffffff',
            '--text-primary': '#333333', '--text-secondary': '#666666', '--text-muted': '#99acc2',
            '--card-bg': '#ffffff', '--card-border': '#dee2e6',
            '--input-bg': '#ffffff', '--input-border': '#ced4da',
            '--accent-color': '#01579A', '--accent-hover': '#0057B7',
            '--nav-bg': '#01579A', '--nav-text': '#ffffff',
        }
    },
    {
        key: 'dark', name: 'Dark', preview: '#1a1a2e',
        vars: {
            '--bg-primary': '#1a1a2e', '--bg-secondary': '#16213e',
            '--text-primary': '#e0e0e0', '--text-secondary': '#aaaaaa', '--text-muted': '#8aa0b6',
            '--card-bg': '#1e293b', '--card-border': '#334155',
            '--input-bg': '#1e293b', '--input-border': '#475569',
            '--accent-color': '#4fc3f7', '--accent-hover': '#81d4fa',
            '--nav-bg': '#0f172a', '--nav-text': '#e0e0e0',
        }
    },
    {
        key: 'skyblue', name: 'Sky Blue', preview: '#039be5',
        vars: {
            '--bg-primary': '#e1f5fe', '--bg-secondary': '#ffffff',
            '--text-primary': '#01579b', '--text-secondary': '#0277bd', '--text-muted': '#7aa7c7',
            '--card-bg': '#ffffff', '--card-border': '#b3e5fc',
            '--input-bg': '#ffffff', '--input-border': '#81d4fa',
            '--accent-color': '#039be5', '--accent-hover': '#0288d1',
            '--nav-bg': '#039be5', '--nav-text': '#ffffff',
        }
    },
    {
        key: 'green', name: 'Forest', preview: '#2e7d32',
        vars: {
            '--bg-primary': '#e8f5e9', '--bg-secondary': '#ffffff',
            '--text-primary': '#1b5e20', '--text-secondary': '#388e3c', '--text-muted': '#85ab87',
            '--card-bg': '#ffffff', '--card-border': '#c8e6c9',
            '--input-bg': '#ffffff', '--input-border': '#a5d6a7',
            '--accent-color': '#2e7d32', '--accent-hover': '#43a047',
            '--nav-bg': '#2e7d32', '--nav-text': '#ffffff',
        }
    },
    {
        key: 'purple', name: 'Royal Purple', preview: '#7b1fa2',
        vars: {
            '--bg-primary': '#f3e5f5', '--bg-secondary': '#ffffff',
            '--text-primary': '#4a148c', '--text-secondary': '#7b1fa2', '--text-muted': '#a888b5',
            '--card-bg': '#ffffff', '--card-border': '#e1bee7',
            '--input-bg': '#ffffff', '--input-border': '#ce93d8',
            '--accent-color': '#7b1fa2', '--accent-hover': '#9c27b0',
            '--nav-bg': '#7b1fa2', '--nav-text': '#ffffff',
        }
    },
    {
        key: 'teal', name: 'Teal', preview: '#00897b',
        vars: {
            '--bg-primary': '#e0f2f1', '--bg-secondary': '#ffffff',
            '--text-primary': '#004d40', '--text-secondary': '#00695c', '--text-muted': '#79a8a2',
            '--card-bg': '#ffffff', '--card-border': '#b2dfdb',
            '--input-bg': '#ffffff', '--input-border': '#80cbc4',
            '--accent-color': '#00897b', '--accent-hover': '#00acc1',
            '--nav-bg': '#00897b', '--nav-text': '#ffffff',
        }
    },
    {
        key: 'orange', name: 'Sunset', preview: '#ef6c00',
        vars: {
            '--bg-primary': '#fff3e0', '--bg-secondary': '#ffffff',
            '--text-primary': '#e65100', '--text-secondary': '#f57c00', '--text-muted': '#c79a78',
            '--card-bg': '#ffffff', '--card-border': '#ffe0b2',
            '--input-bg': '#ffffff', '--input-border': '#ffcc80',
            '--accent-color': '#ef6c00', '--accent-hover': '#fb8c00',
            '--nav-bg': '#ef6c00', '--nav-text': '#ffffff',
        }
    },
    {
        key: 'slate', name: 'Slate', preview: '#546e7a',
        vars: {
            '--bg-primary': '#eceff1', '--bg-secondary': '#ffffff',
            '--text-primary': '#263238', '--text-secondary': '#455a64', '--text-muted': '#90a4ae',
            '--card-bg': '#ffffff', '--card-border': '#cfd8dc',
            '--input-bg': '#ffffff', '--input-border': '#b0bec5',
            '--accent-color': '#546e7a', '--accent-hover': '#607d8b',
            '--nav-bg': '#546e7a', '--nav-text': '#ffffff',
        }
    },
    {
        key: 'crimson', name: 'Crimson', preview: '#c62828',
        vars: {
            '--bg-primary': '#fce4ec', '--bg-secondary': '#ffffff',
            '--text-primary': '#880e4f', '--text-secondary': '#ad1457', '--text-muted': '#c389a3',
            '--card-bg': '#ffffff', '--card-border': '#f8bbd0',
            '--input-bg': '#ffffff', '--input-border': '#f48fb1',
            '--accent-color': '#c62828', '--accent-hover': '#e53935',
            '--nav-bg': '#c62828', '--nav-text': '#ffffff',
        }
    },
];

const STORAGE_KEY = 'pbirs-theme';

export function getTheme(key?: string | null): ThemeDef {
    return THEMES.find(t => t.key === key) ?? THEMES[0];
}

export function applyTheme(theme: ThemeDef) {
    const root = document.documentElement;
    for (const [prop, value] of Object.entries(theme.vars)) {
        root.style.setProperty(prop, value);
    }
    document.body.setAttribute('data-theme', theme.key);
}

interface ThemeContextType {
    theme: ThemeDef;
    setTheme: (key: string) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
    const [theme, setThemeState] = useState<ThemeDef>(() => getTheme(localStorage.getItem(STORAGE_KEY)));

    useLayoutEffect(() => { applyTheme(theme); }, [theme]);

    const setTheme = (key: string) => {
        const t = getTheme(key);
        setThemeState(t);
        localStorage.setItem(STORAGE_KEY, key);
    };

    return (
        <ThemeContext.Provider value={{ theme, setTheme }}>
            {children}
        </ThemeContext.Provider>
    );
};

export const useTheme = () => {
    const ctx = useContext(ThemeContext);
    if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
    return ctx;
};
