/*
 * ServerBadge.tsx — Small status badge shown in the header of each data page
 * (PbiInsights, ReportAdoption, RefreshHistory).
 *
 * The pages fetch AppInfo via appService.getAppInfo() and pass its
 * reportServer.configured / .host fields here. The badge then answers the
 * question "where is this data coming from?" — and, when the answer is
 * "nowhere yet", doubles as the shortcut to the Settings page to fix that.
 */
import { Link } from 'react-router-dom';

/**
 * Shows which report server the dashboard is reading from, or a link to
 * Settings when no connection has been configured yet.
 *
 * @param configured True once a server connection has been saved
 *                   (AppInfo.reportServer.configured). Falsy/undefined renders
 *                   the amber "Not configured" state.
 * @param host       Server host name to display; when configured but missing,
 *                   a generic "Connected" label is shown instead.
 */
const ServerBadge = ({ configured, host }: { configured?: boolean; host?: string }) =>
    configured ? (
        // Green badge: connected. Full host is also in the tooltip in case
        // the badge text is visually truncated.
        <span className="badge badge-green" title={host || ''} style={{ fontSize: '0.7rem' }}>
            <i className="bi bi-hdd-network me-1" />
            {host || 'Connected'}
        </span>
    ) : (
        // Amber badge: nothing configured yet. The whole badge links to
        // /settings so new users can get connected in one click.
        <Link to="/settings" style={{ textDecoration: 'none' }}>
            <span className="badge badge-amber" title="Open Settings to connect your report server" style={{ fontSize: '0.7rem' }}>
                <i className="bi bi-exclamation-triangle me-1" />
                Not configured
            </span>
        </Link>
    );

export default ServerBadge;
