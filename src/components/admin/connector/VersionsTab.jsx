import { useCallback, useEffect, useMemo, useState } from "react";
import { approveVersion, getVersion, getVersionStatus, getVersions, rejectVersion, submitVersion, versionStatusLabel, versionStatusTone, withdrawVersion } from "../../../api/mappingVersions.js";
import { formatDate } from "../../../utils/breach.js";
import { canNow } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn } from "../../shared/ui.js";
import { Empty, ErrorState, lbl, Pill, Shimmer, SourceSelect, td, th } from "./bits.jsx";
import { shortId } from "./helpers.js";

const PENDING = 0;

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

function SubmitModal({ dataSourceId, onClose, onSubmitted }) {
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [problems, setProblems] = useState(null);

    const submit = async () => {
        setBusy(true);
        setError("");
        setProblems(null);
        const res = await submitVersion(dataSourceId, note);
        setBusy(false);
        if (!res.ok) {
            if (res.errors || res.warnings) setProblems({ errors: res.errors || [], warnings: res.warnings || [] });
            else setError(res.error);
            return;
        }
        onSubmitted(res.data);
    };

    return (
        <Modal title="Submit mappings for approval" onClose={() => !busy && onClose()}>
            <div className={`${panel} space-y-4 p-5 sm:p-6`}>
                <div className="pr-8">
                    <h2 className="text-lg font-semibold">Submit mappings for approval</h2>
                    <p className="mt-1 text-sm text-ink-3">This freezes the current column mappings as a new version and sends it to an approver. Erasure jobs keep running on the last approved version until this one is decided.</p>
                </div>
                {problems && (
                    <div className="space-y-2">
                        {problems.errors.length > 0 && <Alert>{problems.errors.length === 1 ? problems.errors[0] : <ul className="list-disc pl-4">{problems.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}</Alert>}
                        {problems.warnings.length > 0 && <Alert tone="warning">{problems.warnings.length === 1 ? problems.warnings[0] : <ul className="list-disc pl-4">{problems.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}</Alert>}
                    </div>
                )}
                <Alert>{error}</Alert>
                <label className={lbl}>Note for the approver (optional)
                    <textarea value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} rows={3} maxLength={500} className={field} />
                </label>
                <div className="flex justify-end gap-2.5">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="button" onClick={submit} disabled={busy} className={primaryBtn}>{busy ? "Submitting..." : "Submit"}</button>
                </div>
            </div>
        </Modal>
    );
}

function VersionDetail({ id, canManage, canApprove, onClose, onChanged }) {
    const [state, setState] = useState({ loading: true, detail: null, error: "" });
    const [busy, setBusy] = useState("");
    const [note, setNote] = useState("");
    const [mode, setMode] = useState(""); // "approve" | "reject" | ""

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
        onChanged();
        onClose();
    };

    const v = state.detail?.version;
    return (
        <Modal title="Mapping version" onClose={() => !busy && onClose()}>
            <div className={`${panel} max-h-[88vh] space-y-4 overflow-y-auto p-5 sm:p-6`}>
                {state.loading ? <Shimmer rows={4} /> : !v ? <Alert>{state.error || "Version not found."}</Alert> : (
                    <>
                        <div className="pr-8">
                            <h2 className="text-lg font-semibold">Version {v.versionNumber}</h2>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                                <Pill tone={versionStatusTone(v.status)}>{versionStatusLabel(v.status)}</Pill>
                                <span>Submitted {formatDate(v.submittedAt)}</span>
                                {v.decidedAt && <span>· Decided {formatDate(v.decidedAt)}</span>}
                            </div>
                        </div>
                        {state.detail.liveChangedSinceSubmit && v.status === PENDING && <Alert tone="warning">The live mappings have changed since this version was submitted. The approver is reviewing a snapshot that is now out of date — consider withdrawing and submitting again.</Alert>}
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
                            <label className={lbl}>Reason for rejecting
                                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className={field} autoFocus />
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
                            {v.status === PENDING && canApprove && mode !== "approve" && <button type="button" onClick={() => setMode(mode === "reject" ? "" : "reject")} disabled={!!busy} className={ghostBtn}>{mode === "reject" ? "Cancel" : "Reject"}</button>}
                            {v.status === PENDING && canApprove && mode === "reject" && <button type="button" onClick={() => act(() => rejectVersion(v.id, note), "reject")} disabled={!!busy} className={primaryBtn}>{busy === "reject" ? "Rejecting..." : "Confirm reject"}</button>}
                            {v.status === PENDING && canApprove && mode !== "reject" && !mode && <button type="button" onClick={() => setMode("approve")} className={primaryBtn}>Approve</button>}
                            {v.status === PENDING && canApprove && mode === "approve" && <button type="button" onClick={() => act(() => approveVersion(v.id, note), "approve")} disabled={!!busy} className={primaryBtn}>{busy === "approve" ? "Approving..." : "Confirm approve"}</button>}
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}

export default function VersionsTab({ sources, query }) {
    const canManage = canNow(["Mapping.Manage"]);
    const canApprove = canNow(["Mapping.Approve"]);
    const [sourceId, setSourceId] = useState("");
    const [status, setStatus] = useState({ loading: false, data: null, error: "" });
    const [list, setList] = useState({ loading: false, rows: [], error: "" });
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");

    const loadAll = useCallback(async (id) => {
        if (!id) return;
        setStatus((s) => ({ ...s, loading: true }));
        setList((s) => ({ ...s, loading: true }));
        const [s1, s2] = await Promise.all([getVersionStatus(id), getVersions(id)]);
        setStatus(s1.ok ? { loading: false, data: s1.data, error: "" } : { loading: false, data: null, error: s1.error });
        setList(s2.ok ? { loading: false, rows: s2.data, error: "" } : { loading: false, rows: [], error: s2.error });
    }, []);

    const pickSource = (id) => { setSourceId(id); setStatus({ loading: false, data: null, error: "" }); setList({ loading: false, rows: [], error: "" }); setFlash(""); if (id) loadAll(id); };

    // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect -- convenience auto-pick when there is only one source
    useEffect(() => { if (sources.rows.length === 1 && !sourceId) pickSource(sources.rows[0].id); }, [sources.rows]);

    const rows = useMemo(() => {
        const q = (query || "").trim().toLowerCase();
        return list.rows.filter((v) => !q || [v.versionNumber, versionStatusLabel(v.status)].some((x) => String(x).toLowerCase().includes(q)));
    }, [list.rows, query]);

    const done = (msg) => { setFlash(msg); setModal(null); loadAll(sourceId); };

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <p className="max-w-3xl text-sm text-ink-3">Admins submit the live column mappings as a version; a different person approves it. Erasure and export jobs only ever run on the approved version — editing mappings afterwards does not change what runs until a new version is approved.</p>
                <label className={`${lbl} w-full max-w-sm`}>Data source
                    <SourceSelect value={sourceId} onChange={pickSource} sources={sources.rows} />
                </label>
            </div>
            <ErrorState error={sources.error} />
            {flash && <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}
            {!sourceId ? (
                <div className={panel}><Empty title="Pick a data source">Choose a data source to see its mapping versions.</Empty></div>
            ) : (
                <>
                    <ErrorState error={status.error} onRetry={() => loadAll(sourceId)} />
                    {status.data && (
                        <div className={`${panel} p-5`}>
                            {!status.data.approvalRequired ? (
                                <Alert tone="info">This is the built-in source, or approval is switched off — mappings take effect as soon as they are saved.</Alert>
                            ) : (
                                <>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-semibold text-ink">Approved:</span>
                                        {status.data.approved ? <Pill tone="ok">Version {status.data.approved.versionNumber}</Pill> : <Pill tone="muted">None yet</Pill>}
                                        {status.data.pending && <><span className="ml-2 text-sm font-semibold text-ink">Pending:</span><Pill tone="warn">Version {status.data.pending.versionNumber}</Pill></>}
                                        {status.data.hasUnsubmittedChanges && <Pill tone="info">Live mappings have unsubmitted changes</Pill>}
                                    </div>
                                    <p className="mt-1.5 text-xs text-muted">{status.data.liveMappingCount} column(s) currently mapped.</p>
                                    {!status.data.approved && !status.data.pending && <Alert tone="warning">No version has ever been approved for this source. Erasure jobs that require approval cannot run on it yet.</Alert>}
                                    {canManage && !status.data.pending && status.data.hasUnsubmittedChanges && (
                                        <div className="mt-3"><button type="button" onClick={() => setModal({ kind: "submit" })} className={primaryBtn}>Submit for approval</button></div>
                                    )}
                                    {canManage && status.data.pending && <p className="mt-3 text-xs text-ink-3">Open version {status.data.pending.versionNumber} below to withdraw it, or wait for a decision.</p>}
                                </>
                            )}
                        </div>
                    )}
                    <div className={`${panel} overflow-hidden`}>
                        <div className="border-b border-line px-5 py-3.5 text-sm font-semibold text-ink">Version history</div>
                        {list.loading ? <Shimmer rows={3} /> : rows.length === 0 ? (
                            <Empty title={list.rows.length ? "No versions match this search" : "No versions submitted yet"}>{list.rows.length ? "Try another search." : "Nothing has been submitted for approval for this source."}</Empty>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[760px]">
                                    <thead className="bg-soft"><tr><th className={`${th} pl-5`}>Version</th><th className={th}>Status</th><th className={th}>Columns</th><th className={th}>Submitted</th><th className={`${th} pr-5`} /></tr></thead>
                                    <tbody className="divide-y divide-line">
                                        {rows.map((v) => (
                                            <tr key={v.id} tabIndex={0} role="button" onClick={() => setModal({ kind: "detail", id: v.id })} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setModal({ kind: "detail", id: v.id }); } }} className="cursor-pointer align-top hover:bg-brand-soft/40 focus-visible:bg-brand-soft/40 focus-visible:outline-none">
                                                <td className={`${td} pl-5 font-semibold text-ink`}>Version {v.versionNumber}<p className="font-mono text-xs text-muted">{shortId(v.id)}</p></td>
                                                <td className={td}><Pill tone={versionStatusTone(v.status)}>{versionStatusLabel(v.status)}</Pill></td>
                                                <td className={td}>{v.mappingCount} col · {v.tableCount} tables</td>
                                                <td className={td}>{formatDate(v.submittedAt)}</td>
                                                <td className={`${td} pr-5 text-right font-semibold text-brand-ink`}>Open</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}
            {modal?.kind === "submit" && <SubmitModal dataSourceId={sourceId} onClose={() => setModal(null)} onSubmitted={(v) => done(`Version ${v.versionNumber} submitted for approval.`)} />}
            {modal?.kind === "detail" && <VersionDetail id={modal.id} canManage={canManage} canApprove={canApprove} onClose={() => setModal(null)} onChanged={() => loadAll(sourceId)} />}
        </>
    );
}
