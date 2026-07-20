interface Props {
    inline?: boolean;
    label?: string;
}

function LoadingSpinner({ inline, label }: Props) {
    if (inline) {
        return (
            <>
                <span className="spinner-border spinner-border-sm" role="status" style={{ color: 'var(--accent-color)' }} />
                {label && <span className="text-muted ms-2">{label}</span>}
            </>
        );
    }

    return (
        <div className="loading-spinner-container">
            <div className="spinner-border" role="status" aria-label="Loading" />
            <div className="loading-message">{label || 'Loading...'}</div>
        </div>
    );
}

export default LoadingSpinner;
