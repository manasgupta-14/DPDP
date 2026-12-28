import { useCallback, useEffect, useMemo, useState } from "react";
import { getPendingVersions, getVersionStatus, getVersions, versionStatusLabel, versionStatusTone } from "../../../api/mappingVersions.js";
import { formatDate } from "../../../utils/breach.js";
import { canNow } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import { ghostBtn, panel, primaryBtn } from "../../shared/ui.js";
import { Empty, ErrorState, lbl, Pill, Shimmer, SourceSelect, td, th } from "./bits.jsx";
import { shortId } from "./helpers.js";
import SubmitModal from "./SubmitModal.jsx";
import VersionDetail from "./VersionDetail.jsx";

async function fetchWaiting(sources, canApprove) {
    if (canApprove) {
        const res = await getPendingVersions();
        if (res.ok) return res.data.map((v) => ({ source: { id: v.dataSourceId, name: v.sourceName }, version: v }));
    }
    const all = await Promise.all(sources.map(async (src) => {
        const res = await getVersionStatus(src.id);
        return res.ok && res.data.approvalRequired && res.data.pending ? { source: src, version: res.data.pending } : null;
    }));
    return all.filter(Boolean);
}

export default function VersionsTab({ sources, query }) {
    const canManage = canNow(["Mapping.Manage"]);
    const canApprove = canNow(["Mapping.Approve"]);
    const [chosenId, setSourceId] = useState("");
    const sourceId = chosenId || (sources.rows.length === 1 ? sources.rows[0].id : "");
    const [fetchedStatus, setStatus] = useState({ loading: false, data: null, error: "" });
    const [fetchedList, setList] = useState({ loading: false, rows: [], error: "" });
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");

    const pending = !!sourceId && !fetchedStatus.data && !fetchedStatus.error;
    const status = pending ? { ...fetchedStatus, loading: true } : fetchedStatus;
    const list = useMemo(() => (pending ? { ...fetchedList, loading: true } : fetchedList), [pending, fetchedList]);

    const [waiting, setWaiting] = useState([]);

    const loadWaiting = useCallback(async (rows) => {
        setWaiting(await fetchWaiting(rows, canApprove));
    }, [canApprove]);

    const loadAll = useCallback(async (id) => {
        if (!id) return;
        setStatus((s) => ({ ...s, loading: true }));
        setList((s) => ({ ...s, loading: true }));
        const [s1, s2] = await Promise.all([getVersionStatus(id), getVersions(id)]);
        setStatus(s1.ok ? { loading: false, data: s1.data, error: "" } : { loading: false, data: null, error: s1.error });
        setList(s2.ok ? { loading: false, rows: s2.data, error: "" } : { loading: false, rows: [], error: s2.error });
    }, []);

    const pickSource = (id) => { if (id === sourceId) return; setSourceId(id); setStatus({ loading: false, data: null, error: "" }); setList({ loading: false, rows: [], error: "" }); setFlash(""); };

    useEffect(() => {
        if (!sourceId) return undefined;
        let active = true;
        Promise.all([getVersionStatus(sourceId), getVersions(sourceId)]).then(([s1, s2]) => {
            if (!active) return;
            setStatus(s1.ok ? { loading: false, data: s1.data, error: "" } : { loading: false, data: null, error: s1.error });
            setList(s2.ok ? { loading: false, rows: s2.data, error: "" } : { loading: false, rows: [], error: s2.error });
        });
        return () => { active = false; };
    }, [sourceId]);

    useEffect(() => {
        let active = true;
        fetchWaiting(sources.rows, canApprove).then((all) => { if (active) setWaiting(all); });
        return () => { active = false; };
    }, [sources.rows, canApprove]);

    const rows = useMemo(() => {
        const q = (query || "").trim().toLowerCase();
        return list.rows.filter((v) => !q || [v.versionNumber, versionStatusLabel(v.status)].some((x) => String(x).toLowerCase().includes(q)));
    }, [list.rows, query]);

    const done = (msg) => { setFlash(msg); setModal(null); loadAll(sourceId); loadWaiting(sources.rows); };

    const review = (item) => { pickSource(item.source.id); setModal({ kind: "detail", id: item.version.id }); };

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <p className="max-w-3xl text-sm text-ink-3">Admins submit the live column mappings as a version; a different person approves it. Erasure and export jobs only ever run on the approved version — editing mappings afterwards does not change what runs until a new version is approved.</p>
                <label className={`${lbl} w-full max-w-sm`}>Data source
                    <SourceSelect value={sourceId} onChange={pickSource} sources={sources.rows} />
                </label>
            </div>
            <ErrorState error={sources.error} />
            {waiting.length > 0 && (
                <div className={`${panel} overflow-hidden`}>
                    <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                        <span className="text-sm font-semibold text-ink">Waiting for approval</span>
                        <Pill tone="warn">{waiting.length}</Pill>
                    </div>
                    <div className="divide-y divide-line">
                        {waiting.map((w) => (
                            <div key={w.version.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                                <div>
                                    <p className="text-sm font-semibold text-ink">{w.source.name} · Version {w.version.versionNumber}</p>
                                    <p className="text-xs text-muted">{w.version.mappingCount} col · {w.version.tableCount} tables · submitted {formatDate(w.version.submittedAt)}{w.version.submittedByName ? ` by ${w.version.submittedByName}` : ""}{w.version.submitNote ? ` · "${w.version.submitNote}"` : ""}</p>
                                </div>
                                <button type="button" onClick={() => review(w)} className={canApprove && w.version.canApprove !== false ? primaryBtn : ghostBtn}>{canApprove && w.version.canApprove !== false ? "Review and decide" : "View"}</button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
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
            {modal?.kind === "submit" && <SubmitModal dataSourceId={sourceId} onClose={() => setModal(null)} onSubmitted={(v) => done(`Version ${v.versionNumber} submitted for approval. Approvers have been notified.`)} />}
            {modal?.kind === "detail" && <VersionDetail id={modal.id} canManage={canManage} canApprove={canApprove} onClose={() => setModal(null)} onChanged={() => { loadAll(sourceId); loadWaiting(sources.rows); }} />}
        </>
    );
}
