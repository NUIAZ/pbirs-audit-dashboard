import { useEffect, useState } from 'react';
import LoadingSpinner from '../Shared/LoadingSpinner';
import { useToast } from '../Toast/Toast';
import {
    getSettings, saveSettings, testConnection,
    type ConnectionSettingsDto, type ConnectionSettingsUpdate, type TestConnectionResult,
} from '../../services/settingsService';

const Settings = () => {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
    const [info, setInfo] = useState<ConnectionSettingsDto | null>(null);

    const [server, setServer] = useState('');
    const [database, setDatabase] = useState('ReportServer');
    const [authMode, setAuthMode] = useState<'sql' | 'windows'>('sql');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [trustCert, setTrustCert] = useState(true);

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

    const buildUpdate = (): ConnectionSettingsUpdate => ({
        server: server.trim(),
        database: database.trim(),
        authMode,
        username: username.trim(),
        password: password || undefined,   // empty = keep stored password
        trustServerCertificate: trustCert,
    });

    const validate = (): string | null => {
        if (!server.trim()) return 'Server is required.';
        if (!database.trim()) return 'Database is required.';
        if (authMode === 'sql' && !username.trim()) return 'Username is required for SQL authentication.';
        if (authMode === 'sql' && !password && !info?.hasPassword) return 'Password is required for SQL authentication.';
        return null;
    };

    const onTest = async () => {
        const error = validate();
        if (error) { setTestResult({ ok: false, message: error }); return; }
        setTesting(true);
        setTestResult(null);
        const result = await testConnection(buildUpdate());
        setTestResult(result);
        setTesting(false);
    };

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
            const message = (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to save settings.';
            showToast(message, 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <LoadingSpinner label="Loading settings..." />;

    return (
        <div className="page">
            <div className="page-header">
                <div>
                    <h1 className="page-title"><i className="bi bi-sliders" /> Settings</h1>
                    <p className="page-subtitle">Connect the dashboard to your Power BI Report Server catalog database</p>
                </div>
            </div>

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

            <div className="panel" style={{ maxWidth: 720 }}>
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

                    {authMode === 'sql' && (
                        <div className="form-row">
                            <div className="form-group">
                                <label>Username *</label>
                                <input type="text" value={username} onChange={e => setUsername(e.target.value)} autoComplete="off" />
                            </div>
                            <div className="form-group">
                                <label>Password {info?.hasPassword ? '' : '*'}</label>
                                <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                                    placeholder={info?.hasPassword ? '•••••••• (unchanged)' : ''} autoComplete="new-password" />
                                {info?.hasPassword && <span className="field-hint">Leave blank to keep the saved password.</span>}
                            </div>
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                        <button className="btn-test" onClick={onTest} disabled={testing || saving}>
                            {testing ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-plug" />} Test Connection
                        </button>
                        <button className="btn-primary" onClick={onSave} disabled={saving || testing}>
                            {saving ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-check-lg" />} Save
                        </button>
                    </div>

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
