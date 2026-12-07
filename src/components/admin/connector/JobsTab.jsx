import { useCallback, useEffect, useMemo, useState } from "react";
import { approveJob, cancelJob, dryRunJob, getComplianceJob, getComplianceJobs, JOB_STATUSES, JOB_TYPES, labelOf, newIdempotencyKey, parseDryRun, runDueJobs, STEP_STATUSES, toneOf } from "../../../api/connector.js";
import { formatDate } from "../../../utils/breach.js";
import { canNow } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn, dangerBtn } from "../../shared/ui.js";
import { Empty, errText, lbl, Pill, PrincipalPicker, Shimmer, td, th } from "./bits.jsx";
import { shortId } from "./helpers.js";

const APPROVABLE = 1; // AwaitingApproval
const CANCELLABLE = new Set([0, 1, 2]); // before it starts running
const ACTIVE = new Set([2, 3]); // Queued / Running: keep refreshing

function DryRunTable({ job }) {
    const d = parseDryRun(job.dryRun);
    if (!d) return null;
    if (d.raw) return <pre className="max-h-40 overflow-auto rounded-lg bg-subtle p-3 text-xs">{d.raw}</pre>;
    const list = Array.isArray(d.sources) ? d.sources : [];
    return (
        <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[520px]">
                <thead className="bg-soft"><tr><th className={`${th} pl-4`}>Data source</th><th className={th}>Columns to erase</th><th className={th}>Exempt</th><th className={th}>Legal hold</th><th className={`${th} pr-4`}>Est. rows</th></tr></thead>
                <tbody className="divide-y divide-line">
                    {list.map((s) => (
                        <tr key={s.dataSourceId ?? s.sourceName}>
                            <td className={`${td} pl-4 font-medium text-ink`}>{s.sourceName}</td>
                            <td className={td}>{s.eligibleColumns}</td>
                            <td className={td}>{s.exemptColumns}</td>
                            <td className={td}>{s.onLegalHold ? <Pill tone="bad">Blocked</Pill> : <Pill tone="ok">None</Pill>}</td>
                            <td className={`${td} pr-4`}>{s.estimatedRows}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function Steps({ job, sources }) {
    const nameOf = (s) => s.dataSourceName || sources.find((x) => x.id === s.dataSourceId)?.name || shortId(s.dataSourceId);
    if (!job.steps.length) return <p className="text-sm text-muted">No steps.</p>;
    return (
        <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[720px]">
                <thead className="bg-soft"><tr><th className={`${th} pl-4`}>Data source</th><th className={th}>Status</th><th className={th}>Estimated</th><th className={th}>Matched</th><th className={th}>Affected</th><th className={th}>Verified zero</th><th className={`${th} pr-4`}>Retries</th></tr></thead>
                <tbody className="divide-y divide-line">
                    {job.steps.map((s) => (
                        <tr key={s.id} className="align-top">
                            <td className={`${td} pl-4 font-medium text-ink`}>{nameOf(s)}{s.error && <span className="mt-0.5 block max-w-[240px] break-words text-xs font-normal text-bad-ink">{s.error}</span>}</td>
                            <td className={td}><Pill tone={toneOf(STEP_STATUSES, s.status)}>{labelOf(STEP_STATUSES, s.status)}</Pill></td>
                            <td className={td}>{s.estimated}</td>
                            <td className={td}>{s.matched}</td>
                            <td className={td}>{s.affected}</td>
                            <td className={td}>{s.status === 2 || s.status === 3 ? (s.verifiedZero ? <Pill tone="ok">Yes</Pill> : <Pill tone="warn">No</Pill>) : "-"}</td>
                            <td className={`${td} pr-4`}>{s.retries}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function NewJobForm({ sources, onClose, onCreated }) {
    const [principal, setPrincipal] = useState(null);
    const [type, setType] = useState(0);
    const [targets, setTargets] = useState([]);
    const [sourceRequestId, setSourceRequestId] = useState("");
    const [key] = useState(newIdempotencyKey);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const needsPrincipal = Number(type) !== 3;
    const toggle = (id) => setTargets((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));

    const submit = async (e) => {
        e.preventDefault();
        const found = {};
        if (needsPrincipal && !principal) found.principal = "Select the data principal this job is for.";
        if (sourceRequestId.trim() && !/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(sourceRequestId.trim())) found.req = "That is not a valid request ID.";
        setErrors(found);
        if (Object.keys(found).length) return;
        setBusy(true);
        setError("");
        const res = await dryRunJob({ dataPrincipalId: principal?.id, sourceRequestId: sourceRequestId.trim(), jobType: type, idempotencyKey: key, targetDataSourceIds: targets });
        setBusy(false);
        if (!res.ok) return setError(res.error);
        onCreated(res.data);
    };

    return (
        <Modal title="New compliance job" onClose={() => !busy && onClose()}>
            <form onSubmit={submit} noValidate className={`${panel} max-h-[88vh] space-y-3 overflow-y-auto p-5 sm:p-6`}>
                <div className="pr-8">
                    <h2 className="text-lg font-semibold">New compliance job</h2>
                    <p className="mt-1 text-sm text-ink-3">This runs a dry run only. Nothing is changed until you review the impact and approve the job.</p>
                </div>
                <label className={lbl}>Job type
                    <select value={type} onChange={(e) => setType(Number(e.target.value))} disabled={busy} className={field}>
                        {JOB_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                </label>
                <div className={lbl}>Data principal {!needsPrincipal && <span className="font-normal text-muted">(optional for a retention sweep)</span>}
                    <PrincipalPicker value={principal} onChange={(p) => { setPrincipal(p); setErrors((er) => ({ ...er, principal: undefined })); }} disabled={busy} />
                    <span className={errText}>{errors.principal}</span>
                </div>
                <fieldset className="text-sm">
                    <legend className="font-medium text-ink-2">Data sources <span className="font-normal text-muted">(none ticked = all active sources)</span></legend>
                    <div className="mt-1.5 max-h-36 space-y-1.5 overflow-y-auto rounded-[10px] border border-line p-3">
                        {sources.length === 0 ? <p className="text-xs text-muted">No data sources yet.</p> : sources.map((s) => (
                            <label key={s.id} className="flex items-center gap-2 text-ink-2"><input type="checkbox" checked={targets.includes(s.id)} onChange={() => toggle(s.id)} disabled={busy} />{s.name}</label>
                        ))}
                    </div>
                </fieldset>
                <label className={lbl}>Rights request ID (optional)
                    <input value={sourceRequestId} onChange={(e) => { setSourceRequestId(e.target.value); setErrors((er) => ({ ...er, req: undefined })); }} disabled={busy} placeholder="The privacy request this job fulfils" className={`${field} font-mono text-xs`} />
                    <span className={errText}>{errors.req}</span>
                </label>
                <Alert>{error}</Alert>
                <div className="flex justify-end gap-2.5 pt-1">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Running dry run..." : "Run dry run"}</button>
                </div>
            </form>
        </Modal>
    );
}

function JobDetail({ jobId, sources, onClose, onChanged }) {
    const manage = canNow(["RetentionPolicy.Manage"]);
    const [state, setState] = useState({ loading: true, job: null, error: "" });
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [confirm, setConfirm] = useState(false);

    const load = useCallback(async (silent) => {
        if (!silent) setState((s) => ({ ...s, loading: true }));
        const res = await getComplianceJob(jobId);
        setState(res.ok ? { loading: false, job: res.data, error: "" } : (s) => ({ loading: false, job: s.job, error: res.error }));
    }, [jobId]);

    useEffect(() => {
        let active = true;
        getComplianceJob(jobId).then((res) => { if (active) setState(res.ok ? { loading: false, job: res.data, error: "" } : { loading: false, job: null, error: res.error }); });
        return () => { active = false; };
    }, [jobId]);

    const running = state.job && ACTIVE.has(state.job.status);
    useEffect(() => {
        if (!running) return undefined;
        const t = setInterval(() => load(true), 4000);
        return () => clearInterval(t);
    }, [running, load]);

    const act = async (kind) => {
        setBusy(kind);
        setError("");
        const res = kind === "approve" ? await approveJob(jobId) : await cancelJob(jobId);
        setBusy("");
        setConfirm(false);
        if (!res.ok) return setError(res.error);
        setState({ loading: false, job: res.data, error: "" });
        onChanged();
    };

    const j = state.job;
    return (
        <Modal title="Compliance job" onClose={() => !busy && onClose()}>
            <div className={`${panel} max-h-[88vh] space-y-4 overflow-y-auto p-5 sm:p-6`}>
                {state.loading && !j ? <Shimmer rows={4} /> : !j ? <Alert>{state.error || "Job not found."}</Alert> : (
                    <>
                        <div className="pr-8">
                            <h2 className="text-lg font-semibold">{labelOf(JOB_TYPES, j.type)} job</h2>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                                <Pill tone={toneOf(JOB_STATUSES, j.status)}>{labelOf(JOB_STATUSES, j.status)}</Pill>
                                <span>Created {formatDate(j.createdAt)}</span>
                                {j.completedAt && <span>· Finished {formatDate(j.completedAt)}</span>}
                                {running && <span className="inline-flex items-center gap-1 text-brand-ink"><Icon name="refresh" className="h-3 w-3 animate-spin" />Updating live</span>}
                            </div>
                            <p className="mt-1 break-all font-mono text-[11px] text-muted">ID {j.id}{j.dataPrincipalId ? ` · principal ${j.dataPrincipalId}` : ""}</p>
                        </div>
                        {j.status === 7 && <Alert tone="warning">Every source is blocked by an active legal hold, so this job cannot be approved. Release the hold or cancel the job.</Alert>}
                        {j.approvedAt && <p className="text-xs text-ink-3">Approved {formatDate(j.approvedAt)}{j.approvedBy ? ` by ${shortId(j.approvedBy)}` : ""}.</p>}
                        <div><p className="mb-2 text-sm font-semibold text-ink">Dry-run impact</p><DryRunTable job={j} /></div>
                        <div><p className="mb-2 text-sm font-semibold text-ink">Steps</p><Steps job={j} sources={sources} /></div>
                        <Alert>{error || state.error}</Alert>
                        {confirm && <Alert tone="warning">Approving queues this job. Matching rows will be masked, nullified or deleted in the connected databases. This cannot be undone.</Alert>}
                        <div className="flex flex-wrap justify-end gap-2.5">
                            <button type="button" onClick={() => load(false)} disabled={!!busy} className={ghostBtn}><Icon name="refresh" className="h-4 w-4" />Refresh</button>
                            {manage && CANCELLABLE.has(j.status) && <button type="button" onClick={() => act("cancel")} disabled={!!busy} className={ghostBtn}>{busy === "cancel" ? "Cancelling..." : "Cancel job"}</button>}
                            {manage && j.status === APPROVABLE && !confirm && <button type="button" onClick={() => setConfirm(true)} className={primaryBtn}>Approve &amp; queue</button>}
                            {manage && j.status === APPROVABLE && confirm && <button type="button" onClick={() => act("approve")} disabled={!!busy} className={dangerBtn}>{busy === "approve" ? "Approving..." : "Yes, approve and queue"}</button>}
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}

export default function JobsTab({ sources, query }) {
    const manage = canNow(["RetentionPolicy.Manage"]);
    const [status, setStatus] = useState("");
    const [state, setState] = useState({ loading: true, rows: [], error: "" });
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");
    const [running, setRunning] = useState(false);

    const load = useCallback(async () => {
        setState((s) => ({ ...s, loading: true }));
        const res = await getComplianceJobs(status);
        setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
    }, [status]);

    useEffect(() => {
        let active = true;
        getComplianceJobs(status).then((res) => { if (active) setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error }); });
        return () => { active = false; };
    }, [status]);

    const rows = useMemo(() => {
        const q = (query || "").trim().toLowerCase();
        return state.rows.filter((j) => !q || [j.id, j.dataPrincipalId, labelOf(JOB_TYPES, j.type), labelOf(JOB_STATUSES, j.status)].some((v) => String(v).toLowerCase().includes(q)));
    }, [state.rows, query]);

    const runDue = async () => {
        setRunning(true);
        setFlash("");
        const res = await runDueJobs(10);
        setRunning(false);
        setModal(null);
        setFlash(res.ok ? (res.data.processed ? `Processed ${res.data.processed} due job${res.data.processed === 1 ? "" : "s"}.` : "No jobs were due.") : res.error);
        load();
    };

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="max-w-3xl text-sm text-ink-3">Every erasure, correction or export starts with a dry run. Review what would change per data source, then approve to queue it. A background worker picks queued jobs up automatically.</p>
                <div className="flex flex-wrap items-center gap-2">
                    <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status" className={`${field} !mt-0 w-48`}>
                        <option value="">All statuses</option>
                        {JOB_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                    <button type="button" onClick={load} disabled={state.loading} className={ghostBtn}><Icon name="refresh" className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />Refresh</button>
                    {manage && <button type="button" onClick={() => { setFlash(""); setModal({ kind: "due" }); }} className={ghostBtn}><Icon name="play" className="h-4 w-4" />Run due jobs</button>}
                    {manage && <button type="button" onClick={() => { setFlash(""); setModal({ kind: "new" }); }} className={primaryBtn}>+ New job</button>}
                </div>
            </div>
            {flash && <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}
            {state.error && <Alert action={<button type="button" onClick={load} className="shrink-0 font-semibold underline">Retry</button>}>{state.error}</Alert>}
            <div className={`${panel} overflow-hidden`}>
                {state.loading ? <Shimmer rows={4} /> : rows.length === 0 ? (
                    <Empty title={state.rows.length ? "No jobs match this search" : state.error ? "Jobs could not be loaded" : "No compliance jobs"}>{state.rows.length || state.error ? "Try another search or status." : 'Use "New job" to run the first dry run.'}</Empty>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px]">
                            <thead className="bg-soft"><tr><th className={`${th} pl-5`}>Job</th><th className={th}>Status</th><th className={th}>Data principal</th><th className={th}>Progress</th><th className={th}>Created</th><th className={`${th} pr-5`} /></tr></thead>
                            <tbody className="divide-y divide-line">
                                {rows.map((j) => {
                                    const done = j.steps.filter((s) => s.status === 2).length;
                                    return (
                                        <tr key={j.id} tabIndex={0} role="button" onClick={() => setModal({ kind: "detail", id: j.id })} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setModal({ kind: "detail", id: j.id }); } }} className="cursor-pointer align-top hover:bg-brand-soft/40 focus-visible:bg-brand-soft/40 focus-visible:outline-none">
                                            <td className={`${td} pl-5`}><p className="font-medium text-ink">{labelOf(JOB_TYPES, j.type)}</p><p className="font-mono text-xs text-muted">{shortId(j.id)}</p></td>
                                            <td className={td}><Pill tone={toneOf(JOB_STATUSES, j.status)}>{labelOf(JOB_STATUSES, j.status)}</Pill></td>
                                            <td className={`${td} font-mono text-[13px]`} title={j.dataPrincipalId}>{j.dataPrincipalId ? shortId(j.dataPrincipalId) : "All (sweep)"}</td>
                                            <td className={td}>{j.steps.length ? `${done} of ${j.steps.length} sources done` : "-"}</td>
                                            <td className={td}>{formatDate(j.createdAt)}</td>
                                            <td className={`${td} pr-5 text-right font-semibold text-brand-ink`}>{j.status === APPROVABLE ? "Review" : "Open"}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
            {modal?.kind === "new" && <NewJobForm sources={sources.rows} onClose={() => setModal(null)} onCreated={(job) => { setFlash("Dry run complete. Review the impact, then approve."); setModal({ kind: "detail", id: job.id }); load(); }} />}
            {modal?.kind === "detail" && <JobDetail jobId={modal.id} sources={sources.rows} onClose={() => setModal(null)} onChanged={load} />}
            {modal?.kind === "due" && (
                <Modal title="Run due jobs" onClose={() => !running && setModal(null)}>
                    <div className={`${panel} mx-auto max-w-md space-y-4 p-5 sm:p-6`}>
                        <h2 className="pr-8 text-lg font-semibold">Run due jobs now?</h2>
                        <p className="text-sm text-ink-3">Processes up to 10 approved jobs right away instead of waiting for the background worker. Data in the connected databases changes and cannot be restored.</p>
                        <div className="flex justify-end gap-2.5">
                            <button type="button" onClick={() => setModal(null)} disabled={running} className={ghostBtn}>Cancel</button>
                            <button type="button" onClick={runDue} disabled={running} className={primaryBtn}>{running ? "Running..." : "Run now"}</button>
                        </div>
                    </div>
                </Modal>
            )}
        </>
    );
}
