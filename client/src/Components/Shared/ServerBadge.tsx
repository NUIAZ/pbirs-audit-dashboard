import { Link } from 'react-router-dom';

/**
 * Shows which report server the dashboard is reading from, or a link to
 * Settings when no connection has been configured yet.
 */
const ServerBadge = ({ configured, host }: { configured?: boolean; host?: string }) =>
    configured ? (
        <span className="badge badge-green" title={host || ''} style={{ fontSize: '0.7rem' }}>
            <i className="bi bi-hdd-network me-1" />
            {host || 'Connected'}
        </span>
    ) : (
        <Link to="/settings" style={{ textDecoration: 'none' }}>
            <span className="badge badge-amber" title="Open Settings to connect your report server" style={{ fontSize: '0.7rem' }}>
                <i className="bi bi-exclamation-triangle me-1" />
                Not configured
            </span>
        </Link>
    );

export default ServerBadge;
