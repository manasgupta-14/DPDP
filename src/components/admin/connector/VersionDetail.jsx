import { useCallback, useEffect, useState } from "react";
import { approveVersion, getPendingVersions, getVersion, rejectVersion, versionStatusLabel, versionStatusTone, withdrawVersion } from "../../../api/mappingVersions.js";
import { markEntityAlertsRead } from "../../../api/notifications.js";
import { refreshAlerts } from "../../../hooks/useAlertFeed.js";
import { formatDate } from "../../../utils/breach.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn } from "../../shared/ui.js";
import { lbl, Pill, Shimmer } from "./bits.jsx";

export const PENDING = 0;

function ChangeList({ changes }) {
    if (!changes) return null;
    if (changes.isFirstVersion) return <p className="text-sm text-ink-3">First version for this source — every mapped column is new.</p>;
    if (!changes.added.length && !changes.removed.length && !changes.changed.length) return <p className="text-sm text-ink-3">No difference from the last approved version.</p>;
    return (
        <div className="space-y-3 text-sm">
            {changes.added.length > 0 && (
                <div><p className="font-semibold text-ok-ink">Added ({changes.added.length})</p><ul className="mt-1 list-disc space-y-0.5 pl-5 font-mono text-[13px] text-ink-2">{changes.added.map((a) => <li key={a}>{a}</li>)}</ul></div>
            )}
            {changes.removed.length > 0 && (
                <div><p className="font-semibold text-bad-ink">Removed ({changes.removed.length})</p><ul className="mt-1 list-disc space-y-0.5 pl-5 font-mono text-[13px] text-ink-2">{changes.removed.map((r) => <li key={r}>{r}</li>)}</ul></div>
            )}
            {changes.changed.length > 0 && (
                <div>
                    <p className="font-semibold text-warn-ink">Changed ({changes.changed.length})</p>
                    <ul className="mt-1 space-y-1.5 pl-5">
                        {changes.changed.map((c) => (
                            <li key={c.column} className="list-disc font-mono text-[13px] text-ink-2">
                                {c.column}
                                <ul className="mt-0.5 list-[circle] pl-5 font-sans text-xs text-muted">
                                    {c.changes.map((f, i) => <li key={i}>{f.field}: <span className="font-mono">{f.from}</span> → <span className="font-mono">{f.to}</span></li>)}
                                </ul>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

export default function VersionDetail({ id, canManage, canApprove, onClose, onChanged }) {
    const [state, setState] = useState({ loading: true, detail: null, error: "" });
    const [busy, setBusy] = useState("");
    const [note, setNote] = useState("");
    const [mode, setMode] = useState(""); // "approve" | "reject" | ""
    const [inbox, setInbox] = useState(undefined); // this version's row in the approver's pending list (undefined = still loading)

    useEffect(() => {
        if (!canApprove) return undefined;
        let active = true;
        getPendingVersions().then((res) => { if (active) setInbox(res.ok ? res.data.find((r) => r.id === id) || null : null); });
        markEntityAlertsRead(id).then((changed) => { if (changed) refreshAlerts(); });
        return () => { active = false; };
    }, [id, canApprove]);

    const load = useCallback(async () => {
        setState((s) => ({ ...s, loading: true }));
        const res = await getVersion(id);
        setState(res.ok ? { loading: false, detail: res.data, error: "" } : { loading: false, detail: null, error: res.error });
    }, [id]);

    useEffect(() => {
        let active = true;
        getVersion(id).then((res) => { if (active) setState(res.ok ? { loading: false, detail: res.data, error: "" } : { loading: false, detail: null, error: res.error }); });
        return () => { active = false; };
    }, [id]);

    const act = async (fn, label) => {
        setBusy(label);
        const res = await fn();
        setBusy("");
        if (!res.ok) { setState((s) => ({ ...s, error: res.error })); return; }
        refreshAlerts();
        onChanged();
        onClose();
    };

    const v = state.detail?.version;
    const selfBlocked = inbox?.id === id && !inbox.canApprove;
    const decisionOff = selfBlocked || inbox === undefined;
    return (
        <Modal title="Mapping version" onClose={() => !busy && onClose()}>
            <div className={`${panel} max-h-[88vh] space-y-4 overflow-y-auto p-5 sm:p-6`}>
                {state.loading ? <Shimmer rows={4} /> : !v ? <Alert>{state.error || "Version not found."}</Alert> : (
                    <>
                        <div className="pr-8">
                            <h2 className="text-lg font-semibold">Version {v.versionNumber}</h2>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                                <Pill tone={versionStatusTone(v.status)}>{versionStatusLabel(v.status)}</Pill>
                                <span>Submitted {formatDate(v.submittedAt)}{inbox?.submittedByName ? ` by ${inbox.submittedByName}` : ""}</span>
                                {v.decidedAt && <span>· Decided {formatDate(v.decidedAt)}</span>}
                            </div>
                        </div>
                        {state.detail.liveChangedSinceSubmit && v.status === PENDING && <Alert tone="warning">The live mappings have changed since this version was submitted. The approver is reviewing a snapshot that is now out of date — consider withdrawing and submitting again.</Alert>}
                        {selfBlocked && v.status === PENDING && <Alert tone="info">You submitted this version, so you cannot approve or reject it. Another person with the approval permission must decide.</Alert>}
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <div className="rounded-lg border border-line p-3"><p className="text-xs text-muted">Columns</p><p className="text-lg font-semibold text-ink">{v.mappingCount}</p></div>
                            <div className="rounded-lg border border-line p-3"><p className="text-xs text-muted">Tables</p><p className="text-lg font-semibold text-ink">{v.tableCount}</p></div>
                            <div className="rounded-lg border border-line p-3"><p className="text-xs text-muted">Exempt</p><p className="text-lg font-semibold text-ink">{v.exemptCount}</p></div>
                            <div className="rounded-lg border border-line p-3"><p className="text-xs text-muted">Sensitive</p><p className="text-lg font-semibold text-ink">{v.sensitiveCount}</p></div>
                        </div>
                        {v.submitNote && <div><p className="text-xs font-semibold text-ink-3">Submitter's note</p><p className="mt-0.5 text-sm text-ink-2">{v.submitNote}</p></div>}
                        {v.decisionNote && <div><p className="text-xs font-semibold text-ink-3">Decision note</p><p className="mt-0.5 text-sm text-ink-2">{v.decisionNote}</p></div>}
                        {state.detail.warnings.length > 0 && <Alert tone="warning">{state.detail.warnings.length === 1 ? state.detail.warnings[0] : <ul className="list-disc pl-4">{state.detail.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}</Alert>}
                        <div><p className="mb-2 text-sm font-semibold text-ink">What changed since the last approved version</p><ChangeList changes={state.detail.changes} /></div>
                        <p className="break-all font-mono text-[11px] text-muted">Snapshot {v.snapshotHash}</p>
                        {state.error && <Alert>{state.error}</Alert>}
                        {mode === "reject" && (
                            <label className={lbl}>Reason for rejecting (required)
                                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className={field} autoFocus />
                                {!note.trim() && <span className="mt-1 block text-xs text-muted">The submitter sees this reason, so say what must change.</span>}
                            </label>
                        )}
                        {mode === "approve" && (
                            <label className={lbl}>Note (optional)
                                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className={field} autoFocus />
                            </label>
                        )}
                        <div className="flex flex-wrap justify-end gap-2.5">
                            <button type="button" onClick={load} disabled={!!busy} className={ghostBtn}><Icon name="refresh" className="h-4 w-4" />Refresh</button>
                            {v.status === PENDING && canManage && !mode && <button type="button" onClick={() => act(() => withdrawVersion(v.id), "withdraw")} disabled={!!busy} className={ghostBtn}>{busy === "withdraw" ? "Withdrawing..." : "Withdraw"}</button>}
                            {v.status === PENDING && canApprove && mode !== "approve" && <button type="button" onClick={() => setMode(mode === "reject" ? "" : "reject")} disabled={!!busy || decisionOff} className={ghostBtn}>{mode === "reject" ? "Cancel" : "Reject"}</button>}
                            {v.status === PENDING && canApprove && mode === "reject" && <button type="button" onClick={() => act(() => rejectVersion(v.id, note), "reject")} disabled={!!busy || decisionOff || !note.trim()} title={note.trim() ? undefined : "Write the reason for rejecting first"} className={primaryBtn}>{busy === "reject" ? "Rejecting..." : "Confirm reject"}</button>}
                            {v.status === PENDING && canApprove && !mode && <button type="button" onClick={() => setMode("approve")} disabled={!!busy || decisionOff} className={primaryBtn}>Approve</button>}
                            {v.status === PENDING && canApprove && mode === "approve" && <button type="button" onClick={() => act(() => approveVersion(v.id, note), "approve")} disabled={!!busy || decisionOff} className={primaryBtn}>{busy === "approve" ? "Approving..." : "Confirm approve"}</button>}
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}
