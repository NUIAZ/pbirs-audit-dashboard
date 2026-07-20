/*
 * Settings — configure the dashboard's connection to the Power BI Report
 * Server catalog database (the SQL Server "ReportServer" database whose
 * dbo.ExecutionLog3 view and dbo.Catalog table feed every other page).
 *
 * What it shows:
 *   - An explanatory info bar (what's read, that access is read-only, that
 *     db_datareader is enough, and that history depth is capped by the
 *     server's ExecutionLogDaysKept setting).
 *   - A conditional info bar when the active connection came from an
 *     environment/configuration value rather than saved settings.
 *   - A connection form: SQL Server host, database name, auth mode
 *     (SQL login vs Windows integrated), username/password (SQL mode only),
 *     and a "trust server certificate" checkbox.
 *   - Test Connection / Save buttons with inline success/failure result.
 *   - A closing info bar about where credentials are stored server-side and
 *     the app's no-built-in-auth posture.
 *
 * API endpoints:
 *   GET  /api/settings       → current settings DTO (never includes the
 *                              password — only a hasPassword boolean)
 *   PUT  /api/settings       → save settings
 *   POST /api/settings/test  → try connecting with the submitted values
 *                              without saving them
 *
 * Password handling (the notable part): the stored password never round-trips
 * to the browser. The GET response only says *whether* one exists
 * (info.hasPassword); the password input always starts empty and shows a
 * "•••••••• (unchanged)" placeholder instead of a value. On submit, an empty
 * password field is sent as `undefined`, which the backend interprets as
 * "keep the stored password". After a successful save the field is cleared
 * again, so the typed secret doesn't linger in component state.
 */
import { useEffect, useState } from 'react';
import LoadingSpinner from '../Shared/LoadingSpinner';
import { useToast } from '../Toast/Toast';
import {
    getSettings, saveSettings, testConnection,
    type ConnectionSettingsDto, type ConnectionSettingsUpdate, type TestConnectionResult,
} from '../../services/settingsService';

/**
 * Settings page component. Loads the current connection settings once on
 * mount, holds each form field as its own controlled state, and offers two
 * actions that share the same payload builder and validator: "Test
 * Connection" (POST, non-destructive) and "Save" (PUT, persists).
 */
const Settings = () => {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);    // initial GET in flight
    const [saving, setSaving] = useState(false);     // PUT in flight (disables both buttons)
    const [testing, setTesting] = useState(false);   // POST /test in flight (ditto)
    const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);   // inline banner under the buttons
    // Server's view of the settings — notably `hasPassword` (a boolean stand-in
    // for the secret itself) and `source` ('environment' when config wins).
    const [info, setInfo] = useState<ConnectionSettingsDto | null>(null);

    /* ── controlled form fields ── */
    const [server, setServer] = useState('');
    const [database, setDatabase] = useState('ReportServer');   // sensible PBIRS default
    const [authMode, setAuthMode] = useState<'sql' | 'windows'>('sql');
    const [username, setUsername] = useState('');
    // Deliberately NOT initialized from the server — the API never returns the
    // stored password, so this field only ever holds what the user types now.
    const [password, setPassword] = useState('');
    const [trustCert, setTrustCert] = useState(true);   // default on: self-signed SQL certs are common

    // Populate the form from the saved settings on mount. Every field except
    // the password is copied into local state; the password box stays empty
    // (its placeholder signals whether a stored password exists).
    useEffect(() => {
        getSettings()
            .then(s => {
                setInfo(s);
                setServer(s.server);
                setDatabase(s.database || 'ReportServer');
                setAuthMode(s.authMode);
                setUsername(s.username);
                setTrustCert(s.trustServerCertificate);
            })
            .catch(() => showToast('Could not load settings.', 'error'))
            .finally(() => setLoading(false));
    }, [showToast]);

    /**
     * Assembles the update payload shared by Test and Save. The password rule
     * is the important bit: an empty field becomes `undefined`, which the
     * backend treats as "leave the stored password alone" — so a user can
     * change the server or database without retyping the secret.
     */
    const buildUpdate = (): ConnectionSettingsUpdate => ({
        server: server.trim(),
        database: database.trim(),
        authMode,
        username: username.trim(),
        password: password || undefined,   // empty = keep stored password
        trustServerCertificate: trustCert,
    });

    /**
     * Client-side validation; returns the first error message, or null when
     * the form is submittable. A blank password is acceptable in SQL mode
     * *only if* the server reports a stored one (info.hasPassword) — i.e.
     * "keep existing" is valid, "never had one" is not. Windows mode needs no
     * credentials at all (the web server's own account is used).
     */
    const validate = (): string | null => {
        if (!server.trim()) return 'Server is required.';
        if (!database.trim()) return 'Database is required.';
        if (authMode === 'sql' && !username.trim()) return 'Username is required for SQL authentication.';
        if (authMode === 'sql' && !password && !info?.hasPassword) return 'Password is required for SQL authentication.';
        return null;
    };

    // Test Connection: validation problems are surfaced in the same inline
    // result banner a failed connection would use (not a toast), keeping all
    // test feedback in one place. Nothing is persisted by this action.
    const onTest = async () => {
        const error = validate();
        if (error) { setTestResult({ ok: false, message: error }); return; }
        setTesting(true);
        setTestResult(null);   // clear a stale banner while the new test runs
        const result = await testConnection(buildUpdate());
        setTestResult(result);
        setTesting(false);
    };

    // Save: persists via PUT, then re-syncs `info` from the response (so
    // hasPassword/source reflect the new reality) and clears the password
    // field — the typed secret is not kept in state once it's stored.
    const onSave = async () => {
        const error = validate();
        if (error) { showToast(error, 'error'); return; }
        setSaving(true);
        try {
            const saved = await saveSettings(buildUpdate());
            setInfo(saved);
            setPassword('');
            showToast('Connection settings saved.');
        } catch (e: unknown) {
            // Prefer the backend's message (e.g. a validation detail) when present.
            const message = (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to save settings.';
            showToast(message, 'error');
        } finally {
            setSaving(false);
        }
    };

    // Full-page spinner until the initial settings GET resolves — rendering
    // the form early would flash empty fields and then overwrite user input.
    if (loading) return <LoadingSpinner label="Loading settings..." />;

    return (
        <div className="page">
            <div className="page-header">
                <div>
                    <h1 className="page-title"><i className="bi bi-sliders" /> Settings</h1>
                    <p className="page-subtitle">Connect the dashboard to your Power BI Report Server catalog database</p>
                </div>
            </div>

            {/* Orientation: what the app reads and the minimal SQL permission needed. */}
            <div className="info-bar">
                <i className="bi bi-info-circle" />
                <div>
                    <p className="info-bar-title">What this connects to</p>
                    <p>
                        The dashboard reads (read-only) from the PBIRS <code>ReportServer</code> SQL database — specifically the standard
                        <code>dbo.ExecutionLog3</code> view and <code>dbo.Catalog</code> table. The account you enter only needs
                        <strong> db_datareader</strong> (or SELECT on those two objects). History is limited by the server's
                        <code> ExecutionLogDaysKept</code> setting (60 days by default).
                    </p>
                </div>
            </div>

            {/* Shown only when the live connection was supplied by app configuration
                rather than settings saved through this page. */}
            {info?.source === 'environment' && (
                <div className="info-bar">
                    <i className="bi bi-gear" />
                    <div>
                        <p className="info-bar-title">Currently configured from the environment</p>
                        <p>
                            The active connection comes from the <code>ReportServerDatabase:Connection</code> configuration value.
                            Saving settings here will override it.
                        </p>
                    </div>
                </div>
            )}

            {/* data-tour anchors the final step of the spotlight tour (see Help/SpotlightTour.tsx). */}
            <div className="panel" style={{ maxWidth: 720 }} data-tour="settings-form">
                <h2 className="panel-title"><i className="bi bi-hdd-network me-2" /> Report Server Connection</h2>
                <div className="form-grid">
                    <div className="form-row">
                        <div className="form-group">
                            <label>SQL Server *</label>
                            <input type="text" value={server} onChange={e => setServer(e.target.value)}
                                placeholder="e.g. MYPBISERVER or MYPBISERVER\INSTANCE" autoComplete="off" />
                            <span className="field-hint">The SQL Server hosting the PBIRS catalog database.</span>
                        </div>
                        <div className="form-group">
                            <label>Database *</label>
                            <input type="text" value={database} onChange={e => setDatabase(e.target.value)} placeholder="ReportServer" autoComplete="off" />
                        </div>
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label>Authentication</label>
                            <select value={authMode} onChange={e => setAuthMode(e.target.value as 'sql' | 'windows')}>
                                <option value="sql">SQL Server login</option>
                                <option value="windows">Windows (integrated)</option>
                            </select>
                            {authMode === 'windows' && (
                                <span className="field-hint">Connects as the account running the web server process.</span>
                            )}
                        </div>
                        <div className="form-group" style={{ justifyContent: 'flex-end' }}>
                            <label className="setting-check" style={{ marginBottom: 8 }}>
                                <input type="checkbox" checked={trustCert} onChange={e => setTrustCert(e.target.checked)} />
                                Trust server certificate
                            </label>
                            <span className="field-hint">Leave checked for servers using a self-signed SQL certificate.</span>
                        </div>
                    </div>

                    {/* Credentials — only relevant (and only rendered) for SQL auth mode. */}
                    {authMode === 'sql' && (
                        <div className="form-row">
                            <div className="form-group">
                                <label>Username *</label>
                                <input type="text" value={username} onChange={e => setUsername(e.target.value)} autoComplete="off" />
                            </div>
                            <div className="form-group">
                                {/* The asterisk (required marker) disappears once a password is stored,
                                    because leaving the field blank then means "keep existing". */}
                                <label>Password {info?.hasPassword ? '' : '*'}</label>
                                {/* The stored password is never fetched or displayed: the value is
                                    always the user's current keystrokes, and the dot placeholder is
                                    just a visual cue that a saved secret exists server-side.
                                    autoComplete="new-password" discourages browser autofill. */}
                                <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                                    placeholder={info?.hasPassword ? '•••••••• (unchanged)' : ''} autoComplete="new-password" />
                                {info?.hasPassword && <span className="field-hint">Leave blank to keep the saved password.</span>}
                            </div>
                        </div>
                    )}

                    {/* Actions — mutually disabled while either request is in flight. */}
                    <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                        <button className="btn-test" onClick={onTest} disabled={testing || saving}>
                            {testing ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-plug" />} Test Connection
                        </button>
                        <button className="btn-primary" onClick={onSave} disabled={saving || testing}>
                            {saving ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-check-lg" />} Save
                        </button>
                    </div>

                    {/* Inline outcome of the last Test Connection (also used for
                        pre-submit validation errors from onTest). */}
                    {testResult && (
                        <div className={`info-bar ${testResult.ok ? 'is-success' : 'is-danger'}`} style={{ marginBottom: 0 }}>
                            <i className={`bi ${testResult.ok ? 'bi-check-circle' : 'bi-x-circle'}`} />
                            <div>
                                <p className="info-bar-title">{testResult.ok ? 'Connection succeeded' : 'Connection failed'}</p>
                                <p>{testResult.message}</p>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Security posture disclosure: where the saved settings live on the
                server and that access control is expected to happen at the host
                layer, since the app itself ships without authentication. */}
            <div className="info-bar" style={{ marginTop: 16, maxWidth: 720 }}>
                <i className="bi bi-shield-lock" />
                <div>
                    <p className="info-bar-title">Where credentials are stored</p>
                    <p>
                        Settings are saved server-side to <code>App_Data/connection.json</code> (excluded from git).
                        This app has no built-in login — restrict access to it and to that file at the host level
                        (reverse proxy auth, IIS Windows auth, network rules, or file permissions).
                    </p>
                </div>
            </div>
        </div>
    );
};

export default Settings;
