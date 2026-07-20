/*
 * Toast.tsx — Lightweight, self-dismissing notification system.
 *
 * App.tsx wraps the app in <ToastProvider>; any component can then call
 * `const { showToast } = useToast()` and fire notifications, e.g. the
 * Settings page uses it to confirm saves and report failures.
 *
 * Design notes:
 *   - Toasts stack in a fixed-position container (.toast-stack, styled in
 *     Toast.css) rendered as a sibling of the app content, so they float
 *     above every page regardless of which route is active.
 *   - Each toast removes itself after 4 seconds; there is no manual dismiss.
 *   - No portal is needed because the provider sits at the top of the tree
 *     and the stack is positioned with fixed CSS.
 */
import { createContext, useContext, useCallback, useState, type ReactNode } from 'react';
import './Toast.css';

/** Visual style of a toast; each type maps to a color class and an icon. */
type ToastType = 'success' | 'error' | 'info';

/** One live toast. `id` keys the list entry and identifies it for removal. */
interface ToastMsg { id: number; message: string; type: ToastType; }

interface ToastContextType {
    /** Shows a toast for 4 seconds. `type` defaults to 'success'. */
    showToast: (message: string, type?: ToastType) => void;
}

// Unlike ThemeContext, this context has a safe no-op default, so calling
// useToast() outside the provider silently does nothing instead of throwing.
const ToastContext = createContext<ToastContextType>({ showToast: () => {} });

/** Hook giving any component access to showToast(). */
export function useToast() { return useContext(ToastContext); }

// Module-level counter for unique toast ids. Simpler than useRef here, and
// monotonically increasing across the app's lifetime, so React keys never
// collide even when several toasts are shown in the same tick.
let nextId = 1;

/**
 * Provides showToast() to descendants and renders the floating toast stack.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastMsg[]>([]);

    // useCallback keeps showToast referentially stable so consumers that put
    // it in effect dependency arrays don't re-run on every provider render.
    const showToast = useCallback((message: string, type: ToastType = 'success') => {
        const id = nextId++;
        setToasts(prev => [...prev, { id, message, type }]);
        // Auto-dismiss: after 4s, filter this toast out by id. The functional
        // updater reads the *current* list, so dismissing one toast never
        // clobbers others added in the meantime.
        setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
    }, []);

    /** Bootstrap Icons class for each toast type. */
    const icon = (type: ToastType) =>
        type === 'success' ? 'bi-check-circle-fill'
        : type === 'error' ? 'bi-exclamation-triangle-fill'
        : 'bi-info-circle-fill';

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            {/* Fixed-position stack; newest toasts append at the end. */}
            <div className="toast-stack">
                {toasts.map(t => (
                    <div key={t.id} className={`toast-item toast-${t.type}`}>
                        <i className={`bi ${icon(t.type)}`} />
                        <span>{t.message}</span>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
