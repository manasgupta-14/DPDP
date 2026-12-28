import { useCallback, useEffect, useState } from "react";
import { acknowledgeDrift, driftKindLabel, driftStatusLabel, getDrift, getErasureReadiness, getSyncRuns, getSyncStatus, issueSourceLabel, runStatusLabel, runStatusTone, runSyncNow, runTriggerLabel, updateSyncSettings } from "../../../api/schemaSync.js";
import { formatDate } from "../../../utils/breach.js";
import { canNow } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn } from "../../shared/ui.js";
import { Empty, ErrorState, lbl, Pill, Shimmer, SourceSelect, td, th } from "./bits.jsx";

function SettingsForm({ dataSourceId, settings, onClose, onSaved }) {
    const [enabled, setEnabled] = useState(settings?.syncEnabled ?? true);
    const [interval, setInterval] = useState(settings?.usesDefaultInterval ? "" : String(settings?.intervalHours ?? ""));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const submit = async (e) => {
        e.preventDefault();
        if (enabled && interval.trim() !== "" && (Number(interval) < 1 || Number(interval) > 168)) return setError("Hours between runs must be from 1 to 168 (one week), or blank for the server default.");
        setBusy(true);
        setError("");
        const res = await updateSyncSettings(dataSourceId, { syncEnabled: enabled, syncIntervalHours: interval.trim() === "" ? null : Number(interval) });
        setBusy(false);
        if (!res.ok) return setError(res.error);
        onSaved();
    };

    return (
        <Modal title="Sync settings" onClose={() => !busy && onClose()}>
            <form onSubmit={submit} className={`${panel} space-y-4 p-5 sm:p-6`}>
                <div className="pr-8">
                    <h2 className="text-lg font-semibold">Sync settings</h2>
                    <p className="mt-1 text-sm text-ink-3">A scheduled sync re-scans the tables, refreshes column suggestions and checks for drift against the approved mapping version. No row values are ever read.</p>
                </div>
                <Alert>{error}</Alert>
                <label className="flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={busy} />Run scheduled sync for this source</label>
                <label className={lbl}>Hours between runs
                    <input value={interval} onChange={(e) => setInterval(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))} disabled={busy || !enabled} inputMode="numeric" placeholder="Server default" className={field} />
                    <span className="mt-1 block text-xs text-muted">From 1 to 168 hours. Leave blank to use the server default.</span>
                </label>
                <div className="flex justify-end gap-2.5">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Saving..." : "Save"}</button>
                </div>
            </form>
        </Modal>
    );
}

function RunsPanel({ dataSourceId }) {
    const [state, setState] = useState({ loading: true, rows: [], error: "" });
    const load = useCallback(async () => {
        setState((s) => ({ ...s, loading: true }));
        const res = await getSyncRuns(dataSourceId, 20);
        setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
    }, [dataSourceId]);
    useEffect(() => {
        let active = true;
        getSyncRuns(dataSourceId, 20).then((res) => { if (active) setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error }); });
        return () => { active = false; };
    }, [dataSourceId]);

    return (
        <div className={`${panel} overflow-hidden`}>
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <span className="text-sm font-semibold text-ink">Recent runs</span>
                <button type="button" onClick={load} disabled={state.loading} className={ghostBtn}><Icon name="refresh" className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />Refresh</button>
            </div>
            <ErrorState error={state.error} onRetry={load} />
            {state.loading ? <Shimmer rows={3} /> : state.rows.length === 0 ? <Empty title="No runs yet">Use "Sync now" to run the first scan.</Empty> : (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[920px]">
                        <thead className="bg-soft"><tr><th className={`${th} pl-5`}>Started</th><th className={th}>Trigger</th><th className={th}>Status</th><th className={th}>Tables</th><th className={th}>Suggestions</th><th className={th}>Findings</th><th className={`${th} pr-5`}>Open after</th></tr></thead>
                        <tbody className="divide-y divide-line">
                            {state.rows.map((r) => (
                                <tr key={r.id} className="align-top">
                                    <td className={`${td} pl-5`}>{formatDate(r.startedAt)}{r.completedAt && <p className="text-xs text-muted">Finished {formatDate(r.completedAt)}</p>}</td>
                                    <td className={td}>{runTriggerLabel(r.trigger)}</td>
                                    <td className={td}><Pill tone={runStatusTone(r.status)}>{runStatusLabel(r.status)}</Pill>{r.errorMessage && <p className="mt-1 max-w-[200px] break-words text-xs text-bad-ink">{r.errorMessage}</p>}</td>
                                    <td className={td}>{r.tablesFound} found<br /><span className="text-xs text-muted">+{r.newTables} new, {r.missingTables} missing, {r.flaggedForReReview} re-review</span></td>
                                    <td className={td}>{r.suggestionsRefreshed ? `+${r.newSuggestions} new` : "Not refreshed"}</td>
                                    <td className={td}>{r.mappingVersionNumber ? <>vs v{r.mappingVersionNumber}: +{r.newFindings} / −{r.resolvedFindings}</> : "No approved version"}</td>
                                    <td className={`${td} pr-5`}>{r.openBlocking > 0 && <Pill tone="bad">{r.openBlocking} blocking</Pill>}{r.openBlocking > 0 && r.openWarnings > 0 && " "}{r.openWarnings > 0 && <Pill tone="warn">{r.openWarnings} warning</Pill>}{!r.openBlocking && !r.openWarnings && "-"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

function ReadinessPanel({ dataSourceId }) {
    const [state, setState] = useState({ loading: false, data: null, error: "" });

    const check = useCallback(async () => {
        setState((s) => ({ ...s, loading: true, error: "" }));
        const res = await getErasureReadiness(dataSourceId);
        setState(res.ok ? { loading: false, data: res.data, error: "" } : (s) => ({ loading: false, data: s.data, error: res.error }));
    }, [dataSourceId]);

    const d = state.data;
    return (
        <div className={`${panel} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
                <span className="text-sm font-semibold text-ink">Erasure readiness</span>
                <button type="button" onClick={check} disabled={state.loading} className={ghostBtn}><Icon name="refresh" className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />{state.loading ? "Checking..." : d ? "Check again" : "Check now"}</button>
            </div>
            <ErrorState error={state.error} onRetry={check} />
            {state.loading && !d ? <Shimmer rows={2} /> : !d ? (
                <Empty title="Not checked yet">Press "Check now" to see whether an erasure on this source would run cleanly. The check connects to the source and reads only its column list.</Empty>
            ) : (
                <div className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center gap-2">
                        <Pill tone={d.ready ? "ok" : "bad"}>{d.ready ? "Ready for erasure" : "Not ready"}</Pill>
                        {d.approvalRequired ? (d.approvedVersionNumber ? <Pill tone="info">Approved version v{d.approvedVersionNumber}</Pill> : <Pill tone="warn">No approved version</Pill>) : <Pill tone="muted">No mapping approval needed</Pill>}
                        <Pill tone={d.liveCheckRan ? "ok" : "warn"}>{d.liveCheckRan ? "Live column check ran" : "Live column check did not run"}</Pill>
                        {d.checkedAt && <span className="text-xs text-muted">Checked {formatDate(d.checkedAt)}</span>}
                    </div>
                    {!d.ready && d.blockedReason && <Alert tone="warning">{d.blockedReason}</Alert>}
                    {d.ready && <Alert tone="success">{d.sourceName ? `${d.sourceName}: ` : ""}nothing blocks an erasure on this source right now.</Alert>}
                    {d.issues.length > 0 && (
                        <div className="overflow-x-auto rounded-lg border border-line">
                            <table className="w-full min-w-[640px]">
                                <thead className="bg-soft"><tr><th className={`${th} pl-4`}>Where</th><th className={th}>Problem</th><th className={th}>Found by</th></tr></thead>
                                <tbody className="divide-y divide-line">
                                    {d.issues.map((i, n) => (
                                        <tr key={`${i.schema}.${i.table}.${i.column}.${n}`} className="align-top">
                                            <td className={`${td} pl-4 font-mono text-[13px]`}>{i.schema}.{i.table}{i.column ? `.${i.column}` : ""}</td>
                                            <td className={td}>{i.kind ? driftKindLabel(i.kind) : "Schema problem"}{i.detail && <p className="mt-0.5 max-w-[320px] text-xs text-muted">{i.detail}</p>}</td>
                                            <td className={td}>{issueSourceLabel(i.source)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {d.notes.length > 0 && <ul className="list-disc space-y-1 pl-5 text-xs text-ink-3">{d.notes.map((n, k) => <li key={k}>{n}</li>)}</ul>}
                </div>
            )}
        </div>
    );
}

function DriftPanel({ dataSourceId, canAck, onChanged }) {
    const [includeResolved, setIncludeResolved] = useState(false);
    const [state, setState] = useState({ loading: true, data: null, error: "" });
    const [ackId, setAckId] = useState("");
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        setState((s) => ({ ...s, loading: true }));
        const res = await getDrift(dataSourceId, includeResolved);
        setState(res.ok ? { loading: false, data: res.data, error: "" } : { loading: false, data: null, error: res.error });
    }, [dataSourceId, includeResolved]);
    useEffect(() => {
        let active = true;
        getDrift(dataSourceId, includeResolved).then((res) => { if (active) setState(res.ok ? { loading: false, data: res.data, error: "" } : { loading: false, data: null, error: res.error }); });
        return () => { active = false; };
    }, [dataSourceId, includeResolved]);

    const ack = async (id) => {
        setBusy(true);
        const res = await acknowledgeDrift(id, note);
        setBusy(false);
        if (!res.ok) { setState((s) => ({ ...s, error: res.error })); return; }
        setAckId("");
        setNote("");
        load();
        onChanged();
    };

    return (
        <div className={`${panel} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
                <span className="text-sm font-semibold text-ink">Drift findings {state.data ? `(${state.data.openBlocking} blocking, ${state.data.openWarnings} warning)` : ""}</span>
                <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-xs text-ink-2"><input type="checkbox" checked={includeResolved} onChange={(e) => setIncludeResolved(e.target.checked)} />Show resolved</label>
                    <button type="button" onClick={load} disabled={state.loading} className={ghostBtn}><Icon name="refresh" className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />Refresh</button>
                </div>
            </div>
            <ErrorState error={state.error} onRetry={load} />
            {state.loading ? <Shimmer rows={3} /> : !state.data || state.data.items.length === 0 ? (
                <Empty title="No drift found">The live schema matches the approved mapping version.</Empty>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[860px]">
                        <thead className="bg-soft"><tr><th className={`${th} pl-5`}>Where</th><th className={th}>Kind</th><th className={th}>Severity</th><th className={th}>Status</th><th className={th}>First seen</th><th className={`${th} pr-5`} /></tr></thead>
                        <tbody className="divide-y divide-line">
                            {state.data.items.map((f) => (
                                <tr key={f.id} className="align-top">
                                    <td className={`${td} pl-5 font-mono text-[13px]`}>{f.schema}.{f.table}{f.column ? `.${f.column}` : ""}</td>
                                    <td className={td}>{driftKindLabel(f.kind)}<p className="mt-0.5 max-w-[260px] text-xs text-muted">{f.detail}</p></td>
                                    <td className={td}>{f.isBlocking ? <Pill tone="bad">Blocking</Pill> : <Pill tone="warn">Warning</Pill>}</td>
                                    <td className={td}>
                                        <Pill tone={f.status === 2 ? "ok" : f.status === 1 ? "info" : "muted"}>{driftStatusLabel(f.status)}</Pill>
                                        {f.acknowledgeNote && <p className="mt-1 max-w-[200px] text-xs text-muted">{f.acknowledgeNote}</p>}
                                    </td>
                                    <td className={td}>{formatDate(f.firstDetectedAt)}</td>
                                    <td className={`${td} pr-5 text-right`}>
                                        {canAck && !f.isBlocking && f.status === 0 && ackId !== f.id && <button type="button" onClick={() => { setAckId(f.id); setNote(""); }} className="font-semibold text-brand-ink hover:underline">Acknowledge</button>}
                                        {f.isBlocking && f.status === 0 && <span className="text-xs text-bad-ink">Fix the source, or approve a new version</span>}
                                        {ackId === f.id && (
                                            <div className="mt-1 flex items-center justify-end gap-1.5">
                                                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (required)" className={`${field} !mt-0 w-40`} />
                                                <button type="button" disabled={busy || !note.trim()} onClick={() => ack(f.id)} className={`${primaryBtn} !px-2.5 !py-1.5`}>Save</button>
                                                <button type="button" disabled={busy} onClick={() => setAckId("")} className={`${ghostBtn} !px-2.5 !py-1.5`}>×</button>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

export default function SyncTab({ sources }) {
    const canManage = canNow(["DataSource.Manage"]);
    const canAck = canNow(["Mapping.Manage"]);
    const [chosenId, setSourceId] = useState("");
    const sourceId = chosenId || (sources.rows.length === 1 ? sources.rows[0].id : "");
    const [fetched, setStatus] = useState({ loading: false, data: null, error: "" });
    const status = sourceId && !fetched.data && !fetched.error ? { ...fetched, loading: true } : fetched;
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");
    const [running, setRunning] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    const loadStatus = useCallback(async (id) => {
        if (!id) return;
        setStatus((s) => ({ ...s, loading: true }));
        const res = await getSyncStatus(id);
        setStatus(res.ok ? { loading: false, data: res.data, error: "" } : { loading: false, data: null, error: res.error });
    }, []);

    const pickSource = (id) => { if (id === sourceId) return; setSourceId(id); setStatus({ loading: false, data: null, error: "" }); setFlash(""); };
    useEffect(() => {
        if (!sourceId) return undefined;
        let active = true;
        getSyncStatus(sourceId).then((res) => { if (active) setStatus(res.ok ? { loading: false, data: res.data, error: "" } : { loading: false, data: null, error: res.error }); });
        return () => { active = false; };
    }, [sourceId]);

    const syncNow = async () => {
        setRunning(true);
        setFlash("");
        const res = await runSyncNow(sourceId);
        setRunning(false);
        if (!res.ok) { setStatus((s) => ({ ...s, error: res.error })); return; }
        setFlash(`Sync finished: ${res.data.run.tablesFound} table(s) found, ${res.data.run.newFindings} new drift finding(s).`);
        setStatus({ loading: false, data: res.data.status, error: "" });
        setRefreshKey((k) => k + 1);
    };

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <p className="max-w-3xl text-sm text-ink-3">A scheduled worker re-scans each source on an interval you set, refreshing column suggestions and checking the live schema against the approved mapping version. Run it now instead of waiting, review what drifted, and acknowledge warnings. Blocking findings stay open until the source is fixed or a new version is approved.</p>
                <label className={`${lbl} w-full max-w-sm`}>Data source
                    <SourceSelect value={sourceId} onChange={pickSource} sources={sources.rows} />
                </label>
            </div>
            <ErrorState error={sources.error} />
            {flash && <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}
            {!sourceId ? (
                <div className={panel}><Empty title="Pick a data source">Choose a data source to see its sync status and drift findings.</Empty></div>
            ) : (
                <>
                    <ErrorState error={status.error} onRetry={() => loadStatus(sourceId)} />
                    {status.loading ? <div className={panel}><Shimmer rows={3} /></div> : status.data && (
                        <div className={`${panel} p-5`}>
                            {status.data.erasureBlocked && <Alert tone="warning">Erasure on the approved version would fail or miss data until the blocking finding(s) below are cleared.</Alert>}
                            <div className="flex flex-wrap items-center gap-2">
                                <Pill tone={status.data.settings?.syncEnabled ? "ok" : "muted"}>{status.data.settings?.syncEnabled ? "Scheduled sync on" : "Scheduled sync off"}</Pill>
                                {status.data.settings?.syncEnabled && <span className="text-xs text-muted">every {status.data.settings.intervalHours}h{status.data.settings.usesDefaultInterval ? " (default)" : ""}</span>}
                                {status.data.approvedVersionNumber ? <Pill tone="info">Comparing against v{status.data.approvedVersionNumber}</Pill> : <Pill tone="warn">No approved version to compare against</Pill>}
                                {status.data.openBlocking > 0 && <Pill tone="bad">{status.data.openBlocking} blocking</Pill>}
                                {status.data.openWarnings > 0 && <Pill tone="warn">{status.data.openWarnings} warning</Pill>}
                            </div>
                            {status.data.lastRun && <p className="mt-2 text-xs text-ink-3">Last run {formatDate(status.data.lastRun.startedAt)} · {runStatusLabel(status.data.lastRun.status)} ({runTriggerLabel(status.data.lastRun.trigger)})</p>}
                            {status.data.settings?.consecutiveFailures > 0 && <Alert tone="warning">{status.data.settings.consecutiveFailures} scheduled run(s) in a row have failed.</Alert>}
                            <div className="mt-3 flex flex-wrap gap-2">
                                {canManage && <button type="button" onClick={syncNow} disabled={running} className={primaryBtn}><Icon name="refresh" className={`h-4 w-4 ${running ? "animate-spin" : ""}`} />{running ? "Syncing..." : "Sync now"}</button>}
                                {canManage && <button type="button" onClick={() => setModal({ kind: "settings" })} className={ghostBtn}><Icon name="gear" className="h-4 w-4" />Settings</button>}
                            </div>
                        </div>
                    )}
                    <ReadinessPanel key={`ready-${sourceId}-${refreshKey}`} dataSourceId={sourceId} />
                    <DriftPanel key={`drift-${sourceId}-${refreshKey}`} dataSourceId={sourceId} canAck={canAck} onChanged={() => loadStatus(sourceId)} />
                    <RunsPanel key={`runs-${sourceId}-${refreshKey}`} dataSourceId={sourceId} />
                </>
            )}
            {modal?.kind === "settings" && <SettingsForm dataSourceId={sourceId} settings={status.data?.settings} onClose={() => setModal(null)} onSaved={() => { setModal(null); setFlash("Sync settings saved."); loadStatus(sourceId); }} />}
        </>
    );
}
