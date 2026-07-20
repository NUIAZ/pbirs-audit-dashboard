/*
 * BrandingContext.tsx — tiny global store for the custom-logo branding state.
 *
 * Why a context: the logo is *displayed* in the Header but *configured* on the
 * Settings page, and the header should update the instant a save succeeds —
 * without a page reload and without the two components knowing about each
 * other. The provider fetches GET /api/branding once on mount; Settings calls
 * refresh() after every successful save, and the Header re-renders from the
 * updated value automatically.
 *
 * `branding` is null until the first fetch resolves (or when it fails, e.g.
 * the backend is down) — consumers treat null as "use the built-in default
 * logo at its default size".
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getBranding, type BrandingDto } from '../../services/brandingService';

interface BrandingContextValue {
    /** Current branding state, or null while loading / when unavailable. */
    branding: BrandingDto | null;
    /** Re-fetches the branding state; called by Settings after a successful save. */
    refresh: () => void;
}

const BrandingContext = createContext<BrandingContextValue>({ branding: null, refresh: () => { } });

/** Provides branding state to the whole app; mounted once in App.tsx. */
export const BrandingProvider = ({ children }: { children: ReactNode }) => {
    const [branding, setBranding] = useState<BrandingDto | null>(null);

    const refresh = useCallback(() => { getBranding().then(setBranding); }, []);

    // Initial load. getBranding() resolves null on failure rather than
    // throwing, so this can never crash the shell.
    useEffect(() => { refresh(); }, [refresh]);

    return (
        <BrandingContext.Provider value={{ branding, refresh }}>
            {children}
        </BrandingContext.Provider>
    );
};

/** Read the branding state anywhere below BrandingProvider (Header, Settings). */
// eslint-disable-next-line react-refresh/only-export-components
export const useBranding = () => useContext(BrandingContext);
