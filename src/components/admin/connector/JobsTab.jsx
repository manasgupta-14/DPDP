import { useCallback, useEffect, useMemo, useState } from "react";
import { approveJob, isApiBridge, cancelJob, downloadJobFile, dryRunJob, getComplianceJob, getComplianceJobsPage, getMappingsByDataSource, isJobTypeSupported, JOB_STATUSES, JOB_TYPE_DSAR, JOB_TYPES, labelOf, newIdempotencyKey, parseDryRun, parseStepError, retryJob, RETRY_POLICY, runDueJobs, STEP_STATUSES, toneOf } from "../../../api/connector.js";
import { formatDate } from "../../../utils/breach.js";
import { canNow, currentUserId } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn, dangerBtn } from "../../shared/ui.js";
import { Empty, ErrorState, errText, lbl, Pill, PrincipalPicker, Shimmer, td, th } from "./bits.jsx";
import { shortId, usePrincipalNames } from "./helpers.js";
import { only } from "../../../utils/validate.js";

const APPROVABLE = 1;
const CANCELLABLE = new Set([0, 1, 2, 3, 7, 9]);
const RETRYABLE = new Set([4, 6]);
const ACTIVE = new Set([2, 3]);
const JOBS_PAGE_SIZE = 20;

const pk = (o, ...keys) => {
    for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null) return o[k];
    return null;
};

function DryRunChecks({ list }) {
    const items = list.map((s) => {
        const lines = [];
        const identity = s.identityCheck;
        const outcome = String(pk(identity, "outcome", "Outcome") ?? "");
        const candidates = (pk(identity, "candidates", "Candidates") ?? []).filter((c) => !pk(c, "linkedToAnotherPrincipal", "LinkedToAnotherPrincipal"));
        if (outcome === "UniqueMatch" || outcome === "AmbiguousMatch") {
            const keys = candidates.map((c) => pk(c, "maskedKey", "MaskedKey")).filter(Boolean).join(", ");
            lines.push({ tone: "warn", text: `${outcome === "UniqueMatch" ? "A matching record was found" : "Several possible records were found"} in this source${keys ? ` (key ${keys})` : ""}, but the person is not linked yet. Open the Identity tab, find the match, confirm it, then create a new dry run.` });
        } else if (outcome === "Unavailable") {
            lines.push({ tone: "warn", text: "The source could not be read to look for this person's identity. Check the connection and run the dry run again." });
        }
        const schema = s.schemaCheck;
        const issues = pk(schema, "issues", "Issues") ?? [];
        const total = Number(pk(schema, "totalIssues", "TotalIssues") ?? issues.length);
        if (total > 0) {
            lines.push({
                tone: "bad",
                text: `Schema check: ${total} problem${total === 1 ? "" : "s"} would break or miss data in this erasure (see Sync → Erasure readiness).`,
                sub: issues.slice(0, 5).map((i) => `${pk(i, "schemaName", "SchemaName") ?? ""}.${pk(i, "tableName", "TableName") ?? ""}${pk(i, "columnName", "ColumnName") ? `.${pk(i, "columnName", "ColumnName")}` : ""}${pk(i, "detail", "Detail") ? `: ${pk(i, "detail", "Detail")}` : ""}`),
            });
        }
        if (s.blockedReason && !s.onLegalHold && !lines.length) lines.push({ tone: "warn", text: s.blockedReason });
        return { s, lines };
    }).filter((x) => x.lines.length);
    if (!items.length) return null;
    return (
        <div className="mt-3 space-y-2">
            {items.map(({ s, lines }) => (
                <Alert key={s.dataSourceId ?? s.sourceName} tone={lines.some((l) => l.tone === "bad") ? "error" : "warning"}>
                    <b>{s.sourceName}</b>
                    {lines.map((l, k) => (
                        <span key={k} className="mt-1 block text-sm">{l.text}{l.sub?.length > 0 && <span className="mt-1 block font-mono text-xs">{l.sub.map((t, n) => <span key={n} className="block break-words">{t}</span>)}</span>}</span>
                    ))}
                </Alert>
            ))}
        </div>
    );
}

const isBridgeRow = (s) => (s.linkedKeys ?? s.LinkedKeys) != null || s.connectionMode === "ApiBridge";

function DryRunTable({ job }) {
    const d = parseDryRun(job.dryRun);
    if (!d) return null;
    if (d.raw) return <pre className="max-h-40 overflow-auto rounded-lg bg-subtle p-3 text-xs">{d.raw}</pre>;
    const list = Array.isArray(d.sources) ? d.sources : [];
    const dsar = job.type === JOB_TYPE_DSAR;
    return (
        <>
            <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full min-w-[700px]">
                    <thead className="bg-soft"><tr><th className={`${th} pl-4`}>Data source</th><th className={th}>Mapping version</th><th className={th}>Linked keys</th><th className={th}>{dsar ? "Columns to export" : "Columns to erase"}</th><th className={th}>Exempt</th><th className={th}>Legal hold</th><th className={`${th} pr-4`}>Columns planned</th></tr></thead>
                    <tbody className="divide-y divide-line">
                        {list.map((s) => (
                            <tr key={s.dataSourceId ?? s.sourceName}>
                                <td className={`${td} pl-4 font-medium text-ink`}>
                                    {s.sourceName}
                                    {(s.note ?? s.Note) && <span className="mt-0.5 block max-w-[280px] break-words text-xs font-normal text-ink-3">{s.note ?? s.Note}</span>}
                                </td>
                                <td className={td}>{isBridgeRow(s) ? "Not used" : s.mappingVersion ? `v${s.mappingVersion}` : "-"}</td>
                                <td className={td}>{isBridgeRow(s) ? (s.linkedKeys ?? s.LinkedKeys ?? 0) : "-"}</td>
                                <td className={td}>{s.eligibleColumns}</td>
                                <td className={td}>{dsar ? "Included" : s.exemptColumns}</td>
                                <td className={td}>{dsar ? "-" : s.onLegalHold ? <Pill tone="bad">Blocked</Pill> : <Pill tone="ok">None</Pill>}</td>
                                <td className={`${td} pr-4`}>{s.estimatedRows}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <DryRunChecks list={list} />
        </>
    );
}

function VerifiedCell({ s, dsar, bridge }) {
    if (bridge && !dsar && s.status === 2) return <Pill tone="ok" title="Kavach cannot look into that database itself. The source system confirmed the result.">Confirmed by source system</Pill>;
    if (dsar) return s.status === 2 ? <span className="text-xs text-ink-3">Not applicable: nothing is changed</span> : "-";
    if (s.status === 2) {
        if (s.verifiedZero) return <Pill tone="ok" title="Re-checked after execution: no matching rows remain">Verified zero</Pill>;
        return (
            <>
                <Pill tone="warn" title="Nothing was re-checked for this step">Not verified</Pill>
                <span className="mt-1 block max-w-[180px] text-xs text-warn-ink">Completed, but no identity key was found, so there was nothing to verify. Link the identity, then re-run if data may still exist.</span>
            </>
        );
    }
    if (s.status === 3) return <Pill tone="warn">Not verified</Pill>;
    if (s.status === 4) return <Pill tone="bad" title="A step is only Completed after the re-check finds 0 rows">No</Pill>;
    return "-";
}

const OWN_JOB_TIP = "You created this job. Another person with the approval permission must approve it.";

function StepError({ s, jobStatus }) {
    const { permanent, message } = parseStepError(s.error);
    if (!message) return null;
    if (s.status === 2) return <span className="mt-0.5 block max-w-[240px] break-words text-xs font-normal text-warn-ink">{message}</span>;
    if (s.status === 5) return <span className="mt-0.5 block max-w-[240px] break-words text-xs font-normal text-ink-3">{message}</span>;
    if (s.status === 6) return <span className="mt-0.5 block max-w-[260px] break-words text-xs font-normal text-brand-ink">{message}<span className="mt-0.5 block text-ink-3">Kavach checks again every few minutes and stops waiting after 7 days.</span></span>;
    return (
        <span className="mt-0.5 block max-w-[260px] break-words text-xs font-normal text-bad-ink">
            {message}
            {s.status === 4 && permanent && <span className="mt-1 block font-semibold">Permanent: this step will not retry by itself. Fix the mapping / schema / permission, then press Retry job.</span>}
            {s.status === 4 && !permanent && (jobStatus === 2 || jobStatus === 3) && <span className="mt-1 block font-semibold text-ink-3">Temporary: the worker will retry with backoff.</span>}
            {s.status === 4 && !permanent && jobStatus !== 2 && jobStatus !== 3 && <span className="mt-1 block font-semibold text-ink-3">Retries are used up. Press Retry job after checking the data source.</span>}
        </span>
    );
}

function Steps({ job, sources }) {
    const dsar = job.type === JOB_TYPE_DSAR;
    const nameOf = (s) => s.dataSourceName || sources.find((x) => x.id === s.dataSourceId)?.name || shortId(s.dataSourceId);
    if (!job.steps.length) return <p className="text-sm text-muted">No steps.</p>;
    return (
        <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[780px]">
                <thead className="bg-soft"><tr><th className={`${th} pl-4`}>Data source</th><th className={th}>Status</th><th className={th}>Columns planned</th><th className={th}>{dsar ? "Rows exported" : "Rows matched"}</th><th className={th}>{dsar ? "Rows changed" : "Rows affected"}</th><th className={th}>{dsar ? "Re-check" : "Verification"}</th><th className={`${th} pr-4`}>Retries</th></tr></thead>
                <tbody className="divide-y divide-line">
                    {job.steps.map((s) => (
                        <tr key={s.id} className="align-top">
                            <td className={`${td} pl-4 font-medium text-ink`}>{nameOf(s)}<StepError s={s} jobStatus={job.status} /></td>
                            <td className={td}><Pill tone={toneOf(STEP_STATUSES, s.status)} title={s.status === 6 ? "Kavach has sent the request and is waiting for the source system to answer" : undefined}>{labelOf(STEP_STATUSES, s.status)}</Pill>{s.status === 4 && parseStepError(s.error).permanent && <span className="mt-1 block"><Pill tone="bad">Permanent</Pill></span>}</td>
                            <td className={td}>{s.estimated}</td>
                            <td className={td}>{s.matched}</td>
                            <td className={td}>{s.affected}</td>
                            <td className={td}><VerifiedCell s={s} dsar={dsar} bridge={isApiBridge(sources.find((x) => x.id === s.dataSourceId)?.mode)} /></td>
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
        if (!isJobTypeSupported(type)) found.type = "This job type is not supported yet.";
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
                        {JOB_TYPES.filter((t) => t.value === 0 || t.value === 2).map((t) => <option key={t.value} value={t.value} disabled={!t.enabled}>{t.enabled ? t.label : `${t.label} (not available yet)`}</option>)}
                    </select>
                    <span className="mt-1 block text-xs text-muted">Erasure and DSAR export are created here. A DSAR export only reads the data (it changes nothing in the sources) and needs a data principal. Retention sweeps are started from the Retention page. Correction is rejected by the server until it is enabled.</span>
                    <span className={errText}>{errors.type}</span>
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
                    <input value={sourceRequestId} onChange={only("guid", (e) => { setSourceRequestId(e.target.value); setErrors((er) => ({ ...er, req: undefined })); })} disabled={busy} placeholder="The privacy request this job fulfils" className={`${field} font-mono text-xs`} />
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

function usePartialMaskCount(job) {
    const [count, setCount] = useState(0);
    const ids = useMemo(() => [...new Set((job?.steps ?? []).map((s) => s.dataSourceId).filter(Boolean))].join(","), [job]);
    const applies = job && (job.type === 0 || job.type === 3);
    useEffect(() => {
        let active = true;
        if (!applies || !ids || !canNow(["DataSource.View"])) return undefined;
        Promise.all(ids.split(",").map((id) => getMappingsByDataSource(id, false))).then((all) => {
            if (!active) return;
            setCount(all.reduce((n, r) => n + (r.ok ? r.data.filter((m) => m.active && !m.exempt && m.action === 0 && m.mask === 4).length : 0), 0));
        });
        return () => { active = false; };
    }, [ids, applies]);
    return applies ? count : 0;
}

function JobDetail({ jobId, sources, onClose, onChanged }) {
    const canRun = canNow(["ComplianceJob.Run"]);
    const canApprove = canNow(["ComplianceJob.Approve"]);
    const [state, setState] = useState({ loading: true, job: null, error: "" });
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [confirm, setConfirm] = useState(false);
    const [confirmRetry, setConfirmRetry] = useState(false);
    const [file, setFile] = useState({ busy: "", done: null, error: "" });

    const download = async (kind) => {
        setFile({ busy: kind, done: null, error: "" });
        const res = await downloadJobFile(jobId, kind);
        setFile(res.ok ? { busy: "", done: res, error: "" } : { busy: "", done: null, error: res.error });
    };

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
        const res = kind === "approve" ? await approveJob(jobId) : kind === "retry" ? await retryJob(jobId) : await cancelJob(jobId);
        setBusy("");
        setConfirm(false);
        setConfirmRetry(false);
        if (!res.ok) return setError(res.error);
        setState({ loading: false, job: res.data, error: "" });
        onChanged();
    };

    const j = state.job;
    const detailIds = useMemo(() => (j?.dataPrincipalId ? [j.dataPrincipalId] : []), [j]);
    const partialMasks = usePartialMaskCount(j);
    const principal = usePrincipalNames(detailIds);
    const isDsar = j?.type === JOB_TYPE_DSAR;
    const ownJob = !!j?.requestedBy && j.requestedBy.toLowerCase() === currentUserId();
    const finished = !!j && (j.status === 4 || j.status === 5);
    const bridgeIds = new Set(sources.filter((x) => isApiBridge(x.mode)).map((x) => x.id));
    const hasBridgeStep = !!j && j.steps.some((s) => bridgeIds.has(s.dataSourceId));
    const waitingSteps = j ? j.steps.filter((s) => s.status === 6).length : 0;
    const verifyGap = !!j && !isDsar && j.status !== 0 && j.steps.some((s) => s.status === 2 && !s.verifiedZero && !bridgeIds.has(s.dataSourceId));
    const permanentSteps = j ? j.steps.filter((s) => s.status === 4 && parseStepError(s.error).permanent).length : 0;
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
                            {j.dataPrincipalId && <p className="mt-1 text-sm text-ink-2">For <span className="font-semibold text-ink">{principal(j.dataPrincipalId).label}</span>{principal(j.dataPrincipalId).ref ? <span className="font-mono text-xs text-muted"> · {principal(j.dataPrincipalId).ref}</span> : null}</p>}
                            <p className="mt-1 break-all font-mono text-[11px] text-muted">ID {j.id}{j.dataPrincipalId ? ` · principal ${j.dataPrincipalId}` : ""}</p>
                        </div>
                        {j.status === 7 && j.steps.some((s) => parseStepError(s.error).message) && (
                            <Alert tone="error">
                                <b>Job blocked: ye theek karna hai</b>
                                {j.steps.filter((s) => parseStepError(s.error).message).map((s, k) => <span key={s.id ?? k} className="mt-1 block text-sm break-words">{s.dataSourceName ? `${s.dataSourceName}: ` : ""}{parseStepError(s.error).message}</span>)}
                            </Alert>
                        )}
                        {j.status === 7 && <Alert tone="warning">A blocked job cannot be approved or retried. Fix the reason shown above (legal hold, missing approved mapping, schema change or missing identity link), then create a <b>new dry run</b>. Cancel this job if it is no longer needed.</Alert>}
                        {j.status === 2 && <Alert tone="info">Queued. The worker runs it as soon as it is due. If a source fails for a temporary reason (timeout, deadlock, network) the job is retried up to {RETRY_POLICY.maxAttempts} times with a growing wait ({RETRY_POLICY.backoff}). After that it is marked Failed.</Alert>}
                        {j.status === 3 && <Alert tone="info">Running. If you cancel it now, the worker notices at its next check and stops without changing the job any further.</Alert>}
                        {j.status === 4 && <Alert tone="warning">Partially completed: some sources finished and some did not. This job does <b>not</b> run again by itself. Fix the cause shown on the failed step, then use <b>Retry job</b>; only failed steps run again.</Alert>}
                        {j.status === 6 && <Alert>Failed (dead-letter). {permanentSteps ? "A step hit a permanent error (mapping, schema, permission or constraint), so retrying alone will not help." : `The job used up its ${RETRY_POLICY.maxAttempts} attempts.`} It does <b>not</b> run again by itself. Fix the cause shown on the step, then use <b>Retry job</b>.</Alert>}
                        {j.status === 9 && <Alert tone="warning">Waiting for a system owner to erase the data. Open the Erasure tasks tab to see what to do and mark it done.</Alert>}
                        {j.status === 8 && <Alert tone="info">Cancelled. Nothing more will run for this job.</Alert>}
                        {waitingSteps > 0 && <Alert tone="info"><b>Source system ke jawab ka intezaar.</b> {waitingSteps} step{waitingSteps === 1 ? " is" : "s are"} waiting for the other system to answer. Kavach checks again every few minutes and stops waiting after 7 days.</Alert>}
                        {partialMasks > 0 && <Alert tone="warning"><b>Partial, not full erasure.</b> {partialMasks} mapped column{partialMasks === 1 ? "" : "s"} in these sources use Partial mask, which keeps the last 4 characters of the value. Change the mapping to Row-unique token or Type-safe constant if the value must be fully erased.</Alert>}
                        {verifyGap && <Alert tone="warning"><b>Verification gap.</b> At least one step is Completed but was not verified (no identity key was found for this person in that source). Nothing was changed there and nothing was re-checked, so do not treat it as erased.</Alert>}
                        {j.approvedAt && <p className="text-xs text-ink-3">Approved {formatDate(j.approvedAt)}{j.approvedBy ? ` by ${shortId(j.approvedBy)}` : ""}.</p>}
                        <div><p className="mb-2 text-sm font-semibold text-ink">Dry-run impact</p><DryRunTable job={j} /></div>
                        <div><p className="mb-2 text-sm font-semibold text-ink">Steps</p><Steps job={j} sources={sources} /></div>
                        {canApprove && ownJob && j.status === APPROVABLE && <Alert tone="info">You created this job, so you cannot approve it. Another person with the approval permission must do it.</Alert>}
                        <Alert>{error || state.error}</Alert>
                        {confirmRetry && <Alert tone="warning">Retry resets the retry counter and runs only the failed steps again. Completed and blocked steps stay as they are. Make sure the cause shown on the step is fixed first.</Alert>}
                        {confirm && !isDsar && <Alert tone="warning">Approving queues this job. Matching rows will be masked, nullified or deleted in the connected databases. This cannot be undone.</Alert>}
                        {confirm && isDsar && <Alert tone="info">Approving queues this export. The sources are only read, nothing is changed. The ZIP holds personal data, so only approvers can download it and it is kept for a limited time.</Alert>}
                        {isDsar && finished && <Alert tone="info">The export is ready. The ZIP holds README.txt, data.json and one CSV per table, and the download is written to the audit log. It expires after a few days: run a new DSAR export if it is gone.</Alert>}
                        {file.done && <Alert tone="success">Saved <b>{file.done.fileName}</b>.{file.done.hash && <span className="mt-1 block break-all font-mono text-xs">SHA-256 {file.done.hash}</span>}</Alert>}
                        <Alert>{file.error}</Alert>
                        <div className="flex flex-wrap justify-end gap-2.5">
                            <button type="button" onClick={() => load(false)} disabled={!!busy} className={ghostBtn}><Icon name="refresh" className="h-4 w-4" />Refresh</button>
                            {isDsar && finished && canApprove && <button type="button" onClick={() => download("dsar")} disabled={!!file.busy} className={ghostBtn}><Icon name="download" className="h-4 w-4" />{file.busy === "dsar" ? "Preparing ZIP..." : "Download export (ZIP)"}</button>}
                            {!isDsar && finished && canNow(["ComplianceJob.View"]) && <button type="button" onClick={() => download("certificate")} disabled={!!file.busy} className={ghostBtn}><Icon name="download" className="h-4 w-4" />{file.busy === "certificate" ? "Preparing PDF..." : "Erasure certificate (PDF)"}</button>}
                            {!isDsar && finished && hasBridgeStep && <span className="max-w-xs text-xs text-ink-3">For API Bridge sources the certificate records that the source system confirmed the erasure. Kavach did not check that database itself.</span>}
                            {canRun && CANCELLABLE.has(j.status) && <button type="button" onClick={() => act("cancel")} disabled={!!busy} className={ghostBtn}>{busy === "cancel" ? "Cancelling..." : "Cancel job"}</button>}
                            {canRun && RETRYABLE.has(j.status) && !confirmRetry && <button type="button" onClick={() => setConfirmRetry(true)} className={primaryBtn}><Icon name="refresh" className="h-4 w-4" />Retry job</button>}
                            {canRun && RETRYABLE.has(j.status) && confirmRetry && <button type="button" onClick={() => act("retry")} disabled={!!busy} className={dangerBtn}>{busy === "retry" ? "Queuing..." : "Yes, retry failed steps"}</button>}
                            {canApprove && j.status === APPROVABLE && !confirm && <button type="button" onClick={() => setConfirm(true)} disabled={ownJob} title={ownJob ? OWN_JOB_TIP : undefined} className={primaryBtn}>Approve &amp; queue</button>}
                            {canApprove && j.status === APPROVABLE && confirm && <button type="button" onClick={() => act("approve")} disabled={!!busy || ownJob} title={ownJob ? OWN_JOB_TIP : undefined} className={dangerBtn}>{busy === "approve" ? "Approving..." : "Yes, approve and queue"}</button>}
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}

export default function JobsTab({ sources, query }) {
    const canRun = canNow(["ComplianceJob.Run"]);
    const [status, setStatus] = useState("");
    const [state, setState] = useState({ loading: true, rows: [], total: 0, error: "" });
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");
    const [running, setRunning] = useState(false);
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");

    // The top search box: wait until typing stops before asking the server.
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch((query || "").trim());
            setPage(1);
        }, 350);
        return () => clearTimeout(timer);
    }, [query]);

    // Only the current page comes from the server.
    const fetchPage = useCallback(() => getComplianceJobsPage(status, { page, pageSize: JOBS_PAGE_SIZE, search }), [status, page, search]);
    const applyPage = (res) => setState(res.ok ? { loading: false, rows: res.data.rows, total: res.data.total, error: "" } : { loading: false, rows: [], total: 0, error: res.error });

    const load = useCallback(async () => {
        setState((s) => ({ ...s, loading: true }));
        applyPage(await fetchPage());
    }, [fetchPage]);

    useEffect(() => {
        let active = true;
        fetchPage().then((res) => { if (active) applyPage(res); });
        return () => { active = false; };
    }, [fetchPage]);

    const principalIds = useMemo(() => state.rows.map((j) => j.dataPrincipalId), [state.rows]);
    const principal = usePrincipalNames(principalIds);
    const rows = state.rows;
    const pages = Math.max(1, Math.ceil(state.total / JOBS_PAGE_SIZE));
    const current = Math.min(page, pages);

    // While a job on this page is running, refresh this page only (not every job).
    const anyActive = state.rows.some((j) => ACTIVE.has(j.status));
    useEffect(() => {
        if (!anyActive) return undefined;
        let active = true;
        const t = setInterval(async () => {
            if (document.hidden) return;
            const res = await fetchPage();
            if (active && res.ok) applyPage(res);
        }, 6000);
        return () => { active = false; clearInterval(t); };
    }, [anyActive, fetchPage]);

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
                <p className="max-w-3xl text-sm text-ink-3">Every erasure, retention sweep or DSAR export starts with a dry run. Review what would change per data source, then approve to queue it. A background worker picks queued jobs up automatically. You only see and run your own organisation's jobs.</p>
                <div className="flex flex-wrap items-center gap-2">
                    <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by status" className={`${field} !mt-0 w-48`}>
                        <option value="">All statuses</option>
                        {JOB_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                    <button type="button" onClick={load} disabled={state.loading} className={ghostBtn}><Icon name="refresh" className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />Refresh</button>
                    {canRun && <button type="button" onClick={() => { setFlash(""); setModal({ kind: "due" }); }} className={ghostBtn}><Icon name="play" className="h-4 w-4" />Run due jobs</button>}
                    {canRun && <button type="button" onClick={() => { setFlash(""); setModal({ kind: "new" }); }} className={primaryBtn}>+ New job</button>}
                </div>
            </div>
            {flash && <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}
            <ErrorState error={state.error} onRetry={load} />
            <div className={`${panel} overflow-hidden`}>
                {state.loading ? <Shimmer rows={4} /> : rows.length === 0 ? (
                    <Empty title={search || status !== "" ? "No jobs match this search" : state.error ? "Jobs could not be loaded" : "No compliance jobs"}>{search || status !== "" || state.error ? "Try another search or status." : 'Use "New job" to run the first dry run.'}</Empty>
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
                                            <td className={td} title={j.dataPrincipalId}>{j.dataPrincipalId ? (principal(j.dataPrincipalId).known ? <><p className="font-medium text-ink">{principal(j.dataPrincipalId).label}</p>{principal(j.dataPrincipalId).ref && <p className="font-mono text-xs text-muted">{principal(j.dataPrincipalId).ref}</p>}</> : <span className="font-mono text-[13px]">{shortId(j.dataPrincipalId)}</span>) : "All (sweep)"}</td>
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
                {!state.loading && state.total > JOBS_PAGE_SIZE && (
                    <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-ink-3">
                        <span>Page {current} of {pages} · {state.total} jobs</span>
                        <div className="flex gap-2">
                            <button type="button" className={ghostBtn} disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
                            <button type="button" className={ghostBtn} disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
                        </div>
                    </div>
                )}
            </div>
            {modal?.kind === "new" && <NewJobForm sources={sources.rows} onClose={() => setModal(null)} onCreated={(job) => { setFlash("Dry run complete. Review the impact, then approve."); setModal({ kind: "detail", id: job.id }); load(); }} />}
            {modal?.kind === "detail" && <JobDetail jobId={modal.id} sources={sources.rows} onClose={() => setModal(null)} onChanged={load} />}
            {modal?.kind === "due" && (
                <Modal title="Run due jobs" onClose={() => !running && setModal(null)}>
                    <div className={`${panel} mx-auto max-w-md space-y-4 p-5 sm:p-6`}>
                        <h2 className="pr-8 text-lg font-semibold">Run due jobs now?</h2>
                        <p className="text-sm text-ink-3">Processes up to 10 approved jobs of your organisation right away instead of waiting for the background worker. Other organisations' jobs are never touched. Data in the connected databases changes and cannot be restored.</p>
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
