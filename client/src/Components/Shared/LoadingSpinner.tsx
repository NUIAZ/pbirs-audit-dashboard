/*
 * LoadingSpinner.tsx — Shared loading indicator in two sizes.
 *
 * Used in two distinct situations:
 *   - App.tsx renders the full-size (block) variant as the <Suspense>
 *     fallback while a lazy-loaded route chunk downloads.
 *   - Pages can render the `inline` variant next to text or inside buttons
 *     for smaller, in-context waits.
 *
 * The spinner itself is Bootstrap's .spinner-border animation; only the
 * layout wrapper differs between the two variants.
 */

interface Props {
    /** Render a small inline spinner (fragment, no wrapper div) instead of the centered block variant. */
    inline?: boolean;
    /** Message beside/below the spinner. The block variant defaults to "Loading..."; the inline variant shows nothing unless provided. */
    label?: string;
}

/**
 * Loading indicator. `inline` renders a small accent-colored spinner that
 * flows with surrounding text; otherwise a larger centered spinner with a
 * message underneath fills its container.
 */
function LoadingSpinner({ inline, label }: Props) {
    if (inline) {
        // Fragment (no wrapper) so it inherits the parent's layout — usable
        // inside buttons, table cells, or beside labels.
        return (
            <>
                <span className="spinner-border spinner-border-sm" role="status" style={{ color: 'var(--accent-color)' }} />
                {label && <span className="text-muted ms-2">{label}</span>}
            </>
        );
    }

    // Block variant: centered container (styled in shared CSS) with the
    // message below the spinner.
    return (
        <div className="loading-spinner-container">
            <div className="spinner-border" role="status" aria-label="Loading" />
            <div className="loading-message">{label || 'Loading...'}</div>
        </div>
    );
}

export default LoadingSpinner;
