import { useCallback, useEffect, useMemo, useState } from "react";
import { getLegalHolds, placeLegalHold, releaseLegalHold } from "../../../api/connector.js";
import { formatDate } from "../../../utils/breach.js";
import { canNow } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn, dangerBtn } from "../../shared/ui.js";
import { Empty, ErrorState, errText, lbl, Pill, PrincipalPicker, Shimmer, SourceSelect, td, th } from "./bits.jsx";
import { shortId, usePrincipalNames } from "./helpers.js";
import { only, textError, addErrors } from "../../../utils/validate.js";

function PlaceForm({ sources, onClose, onSaved }) {
    const [principal, setPrincipal] = useState(null);
    const [sourceId, setSourceId] = useState("");
    const [reason, setReason] = useState("");
    const [caseRef, setCaseRef] = useState("");
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const submit = async (e) => {
        e.preventDefault();
        const found = {};
        if (!principal) found.principal = "Select the data principal.";
        if (!reason.trim()) found.reason = "A reason is required.";
        else if (reason.trim().length > 500) found.reason = "Max 500 characters.";
        if (caseRef.length > 120) found.caseRef = "Max 120 characters.";
        setErrors(found);
        addErrors(found, { reason: textError(reason, "reason", { min: 5 }) });
        if (Object.keys(found).length) return;
        setBusy(true);
        setError("");
        const res = await placeLegalHold({ dataPrincipalId: principal.id, dataSourceId: sourceId, reason, caseRef });
        setBusy(false);
        if (!res.ok) return setError(res.error);
        onSaved(`Legal hold placed on ${principal.name || principal.referenceId}.`);
    };
    return (
        <Modal title="Place legal hold" onClose={() => !busy && onClose()}>
            <form onSubmit={submit} noValidate className={`${panel} max-h-[88vh] space-y-3 overflow-y-auto p-5 sm:p-6`}>
                <div className="pr-8">
                    <h2 className="text-lg font-semibold">Place legal hold</h2>
                    <p className="mt-1 text-sm text-ink-3">While a hold is active, erasure and retention jobs skip this person. A DSAR export is not stopped by a hold.</p>
                </div>
                <div className={lbl}>Data principal<PrincipalPicker value={principal} onChange={(p) => { setPrincipal(p); setErrors((er) => ({ ...er, principal: undefined })); }} disabled={busy} /><span className={errText}>{errors.principal}</span></div>
                <label className={lbl}>Applies to
                    <SourceSelect value={sourceId} onChange={setSourceId} sources={sources} disabled={busy} allowAll allLabel="Whole organisation (every data source)" />
                </label>
                <label className={lbl}>Reason
                    <textarea value={reason} onChange={(e) => { setReason(e.target.value); setErrors((er) => ({ ...er, reason: undefined })); }} disabled={busy} rows={3} maxLength={500} placeholder="e.g. Pending court proceeding" className={field} />
                    <span className={errText}>{errors.reason}</span>
                </label>
                <label className={lbl}>Case reference (optional)
                    <input value={caseRef} onChange={only("reference", (e) => setCaseRef(e.target.value))} disabled={busy} maxLength={120} placeholder="e.g. CASE/2026/0142" className={field} />
                    <span className={errText}>{errors.caseRef}</span>
                </label>
                <Alert>{error}</Alert>
                <div className="flex justify-end gap-2.5 pt-1">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Placing..." : "Place hold"}</button>
                </div>
            </form>
        </Modal>
    );
}

export default function LegalHoldsTab({ sources, query }) {
    const manage = canNow(["ComplianceJob.Run"]); // backend has no permission on legal holds; follows the job permission
    const [activeOnly, setActiveOnly] = useState(true);
    const [state, setState] = useState({ loading: true, rows: [], error: "" });
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");
    const [releasing, setReleasing] = useState(false);

    const load = useCallback(async () => {
        setState((s) => ({ ...s, loading: true }));
        const res = await getLegalHolds(activeOnly);
        setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
    }, [activeOnly]);

    useEffect(() => {
        let active = true;
        getLegalHolds(activeOnly).then((res) => {
            if (active) setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
        });
        return () => { active = false; };
    }, [activeOnly]);

    const principalIds = useMemo(() => state.rows.map((h) => h.dataPrincipalId), [state.rows]);
    const principal = usePrincipalNames(principalIds);
    const rows = useMemo(() => {
        const q = (query || "").trim().toLowerCase();
        return state.rows.filter((h) => !q || [h.reason, h.caseRef, h.dataPrincipalId, principal(h.dataPrincipalId).label, principal(h.dataPrincipalId).ref].some((v) => String(v ?? "").toLowerCase().includes(q)));
    }, [state.rows, query, principal]);
    const sourceName = (id) => sources.rows.find((s) => s.id === id)?.name || shortId(id);

    const release = async () => {
        setReleasing(true);
        const res = await releaseLegalHold(modal.item.id);
        setReleasing(false);
        if (!res.ok) return setModal({ ...modal, error: res.error });
        setModal(null);
        setFlash("Legal hold released. Erasure jobs can include this person again.");
        load();
    };

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="max-w-3xl text-sm text-ink-3">A hold stops erasure and retention jobs for one person, either everywhere or in a single data source. Release it when the legal need ends.</p>
                <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} />Active only</label>
                    <button type="button" onClick={load} disabled={state.loading} className={ghostBtn}><Icon name="refresh" className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />Refresh</button>
                    {manage && <button type="button" onClick={() => { setFlash(""); setModal({ kind: "place" }); }} className={primaryBtn}>+ Place hold</button>}
                </div>
            </div>
            {flash && <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}
            <ErrorState error={state.error} onRetry={load} />
            <div className={`${panel} overflow-hidden`}>
                {state.loading ? <Shimmer rows={3} /> : rows.length === 0 ? (
                    <Empty title={state.rows.length ? "No holds match this search" : state.error ? "Legal holds could not be loaded" : activeOnly ? "No active legal holds" : "No legal holds"}>{state.rows.length || state.error ? "Try another search." : "Erasure jobs run normally for everyone."}</Empty>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px]">
                            <thead className="bg-soft"><tr><th className={`${th} pl-5`}>Data principal</th><th className={th}>Scope</th><th className={th}>Reason</th><th className={th}>Placed</th><th className={th}>Status</th><th className={`${th} pr-5`} /></tr></thead>
                            <tbody className="divide-y divide-line">
                                {rows.map((h) => (
                                    <tr key={h.id} className="align-top hover:bg-soft">
                                        <td className={`${td} pl-5`} title={h.dataPrincipalId}>{principal(h.dataPrincipalId).known ? <><p className="font-medium text-ink">{principal(h.dataPrincipalId).label}</p>{principal(h.dataPrincipalId).ref && <p className="font-mono text-xs text-muted">{principal(h.dataPrincipalId).ref}</p>}</> : <span className="font-mono text-[13px]">{shortId(h.dataPrincipalId)}</span>}</td>
                                        <td className={td}>{h.dataSourceId ? sourceName(h.dataSourceId) : <Pill tone="info">Whole organisation</Pill>}</td>
                                        <td className={td}><p className="max-w-xs text-ink">{h.reason}</p>{h.caseRef && <p className="mt-0.5 font-mono text-xs text-muted">{h.caseRef}</p>}</td>
                                        <td className={td}>{formatDate(h.placedAt)}</td>
                                        <td className={td}><Pill tone={h.active ? "warn" : "muted"}>{h.active ? "Active" : "Released"}</Pill>{!h.active && <span className="mt-1 block text-xs text-muted">{formatDate(h.releasedAt)}</span>}</td>
                                        <td className={`${td} pr-5 text-right`}>{manage && h.active && <button type="button" onClick={() => { setFlash(""); setModal({ kind: "release", item: h }); }} className="font-semibold text-brand-ink hover:underline">Release</button>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
            {modal?.kind === "place" && <PlaceForm sources={sources.rows} onClose={() => setModal(null)} onSaved={(m) => { setModal(null); setFlash(m); load(); }} />}
            {modal?.kind === "release" && (
                <Modal title="Release legal hold" onClose={() => !releasing && setModal(null)}>
                    <div className={`${panel} mx-auto max-w-md space-y-4 p-5 sm:p-6`}>
                        <h2 className="pr-8 text-lg font-semibold">Release this hold?</h2>
                        <p className="text-sm text-ink-3">"{modal.item.reason}" will no longer protect this person. Their data can be erased by the next job.</p>
                        <Alert>{modal.error}</Alert>
                        <div className="flex justify-end gap-2.5">
                            <button type="button" onClick={() => setModal(null)} disabled={releasing} className={ghostBtn}>Cancel</button>
                            <button type="button" onClick={release} disabled={releasing} className={dangerBtn}>{releasing ? "Releasing..." : "Release hold"}</button>
                        </div>
                    </div>
                </Modal>
            )}
        </>
    );
}
