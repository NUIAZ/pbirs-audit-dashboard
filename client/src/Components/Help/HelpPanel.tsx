/*
 * HelpPanel.tsx — the in-app help/quick-reference modal, opened by the "?"
 * button in the Header.
 *
 * Contents mirror the README's setup guide in condensed form: how to connect
 * a report server, what each page does, and a few gotchas (log retention,
 * what counts as an "open"). The panel also hosts the entry point for the
 * spotlight feature tour (SpotlightTour.tsx) — App.tsx swaps this modal out
 * for the tour when "Start tour" is clicked.
 */
import './help.css';

interface HelpPanelProps {
    /** Close the panel (backdrop click, X button, or Esc handled by the caller's overlay). */
    onClose: () => void;
    /** Close the panel and launch the spotlight tour (state owned by App.tsx). */
    onStartTour: () => void;
}

/** Centered modal with a dimmed click-to-dismiss backdrop. Purely presentational — all state lives in App.tsx. */
const HelpPanel = ({ onClose, onStartTour }: HelpPanelProps) => (
    <>
        <div className="help-overlay" onClick={onClose} />
        <div className="help-modal" role="dialog" aria-modal="true" aria-label="Help">
            <div className="help-header">
                <span><i className="bi bi-question-circle" /> Help</span>
                <button type="button" className="help-close" onClick={onClose} aria-label="Close help">
                    <i className="bi bi-x-lg" />
                </button>
            </div>

            <div className="help-body">
                {/* Tour call-to-action — the same tour auto-runs on first visit. */}
                <div className="help-tour-cta">
                    <div>
                        <b>New here?</b>
                        <span>Take the 60-second spotlight tour of the app.</span>
                    </div>
                    <button type="button" className="btn-primary" onClick={onStartTour}>
                        <i className="bi bi-stars" /> Start tour
                    </button>
                </div>

                <h3>Getting connected</h3>
                <ol>
                    <li>Open <b>Settings</b> in the sidebar.</li>
                    <li>Enter the SQL Server that hosts your <code>ReportServer</code> catalog database —
                        the database behind your report server, not the web portal URL.</li>
                    <li>Hit <b>Test Connection</b>, then <b>Save</b>. A read-only login with SELECT on
                        <code>ExecutionLog3</code> and <code>Catalog</code> is all the app needs.</li>
                </ol>

                <h3>The pages</h3>
                <ul>
                    <li><b>Insights</b> — KPIs, daily activity charts, top reports, refresh outcomes.</li>
                    <li><b>Report Adoption</b> — opens and unique users per report; <b>double-click a row</b> for
                        the per-user breakdown.</li>
                    <li><b>Refresh History</b> — per-report refresh health; <b>click a stat card</b> to filter
                        the table.</li>
                </ul>

                <h3>Good to know</h3>
                <ul>
                    <li>History is capped by the server&apos;s <code>ExecutionLogDaysKept</code> setting
                        (60 days by default) — the longer time windows only fill up after you raise it.</li>
                    <li>&quot;Report opens&quot; counts interactive Power BI (.pbix) report views.</li>
                    <li>Use the <i className="bi bi-palette" /> button for themes (including dark mode). Upload your
                        company logo — and set its size — in the <b>Settings</b> page&apos;s Company Logo section.</li>
                </ul>
            </div>
        </div>
    </>
);

export default HelpPanel;
