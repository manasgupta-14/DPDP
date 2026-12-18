import { useEffect, useState } from "react";
import { getIngestionJob } from "../../../api/ingestion.js";
import { formatWhen } from "../../../utils/bulkImport.js";
import { CHANNEL_LABEL, JOB_STATUS, copyText, fmtCount, isRunning, readableCheckpoint, sourceTable } from "../../../utils/ingestion.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import StatTile from "../../shared/StatTile.jsx";
import { ghostBtn, panel } from "../../shared/ui.js";
import { JobBadge } from "./Badges.jsx";
import FailureTable from "./FailureTable.jsx";

const POLL_MS = 3000;

function Fact({ label, children }) {
    return (
        <div>
            <dt className="text-xs font-semibold text-ink-2">{label}</dt>
            <dd className="mt-0.5 break-words text-sm text-ink-3">{children || "-"}</dd>
        </div>
    );
}

// Split bar: how the received rows ended up. Only drawn once something has been received.
function OutcomeBar({ job }) {
    const total = job.received;
    if (!total) return null;
    const part = (n) => `${Math.max(0, Math.min(100, (n / total) * 100))}%`;
    return (
        <div>
            <div className="flex h-2.5 overflow-hidden rounded-full" style={{ background: "var(--k-track)" }} role="img" aria-label={`${fmtCount(job.inserted)} added, ${fmtCount(job.updated)} updated, ${fmtCount(job.failed)} rejected, out of ${fmtCount(total)} received`}>
                <div className="h-full bg-ok" style={{ width: part(job.inserted) }} />
                <div className="h-full bg-brand" style={{ width: part(job.updated) }} />
                <div className="h-full bg-bad" style={{ width: part(job.failed) }} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full bg-ok" />Added as new people</span>
                <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full bg-brand" />Updated existing people</span>
                <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full bg-bad" />Rejected</span>
            </div>
        </div>
    );
}

export default function JobDetail({ jobId, onBack }) {
    const [job, setJob] = useState(null);
    const [error, setError] = useState("");
    const [nonce, setNonce] = useState(0);
    const [copied, setCopied] = useState(false);

    // Refreshes by itself every few seconds while the load is still running.
    useEffect(() => {
        let active = true;
        let timer;
        const tick = async () => {
            const res = await getIngestionJob(jobId);
            if (!active) return;
            if (res.ok) {
                setJob(res.data);
                setError("");
                if (isRunning(res.data.status)) timer = setTimeout(tick, POLL_MS);
            } else {
                setError(res.error);
            }
        };
        tick();
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [jobId, nonce]);

    const copyId = async () => {
        if (await copyText(jobId)) {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        }
    };

    const running = job ? isRunning(job.status) : false;
    const accounted = job ? job.inserted + job.updated + job.failed : 0;
    const mergedInside = job && !running && job.received > accounted ? job.received - accounted : 0;

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <button type="button" onClick={onBack} className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline">
                        <Icon name="arrow" className="h-4 w-4 rotate-180" /> All loads
                    </button>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">{job?.sourceSystem || "Load"}</h1>
                        {job && <JobBadge status={job.status} />}
                    </div>
                    <p className="mt-1.5 text-sm text-ink-3">{job ? CHANNEL_LABEL[job.channel] ?? job.channel : "Loading details..."}</p>
                </div>
                <button type="button" onClick={() => setNonce((n) => n + 1)} className={ghostBtn}>
                    <Icon name="refresh" className="h-4 w-4" /> Refresh
                </button>
            </header>

            {error && <Alert action={<button type="button" onClick={() => setNonce((n) => n + 1)} className="shrink-0 font-semibold underline">Retry</button>}>{error}</Alert>}

            {!job && !error && <div className="h-40 pg-shimmer rounded-[14px]" aria-busy="true" />}

            {job && (
                <>
                    {running && <Alert tone="info">Still loading. Numbers below update by themselves every few seconds. You can leave this page; the load keeps going on the server.</Alert>}
                    {job.status === JOB_STATUS.FAILED && <Alert>{job.error || "This load stopped because of an error."}</Alert>}

                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <StatTile label="Received" value={job.received} icon="list" tone="muted" hint="Rows that reached Kavach" />
                        <StatTile label="Added" value={job.inserted} icon="userCheck" tone="ok" hint="New data principals" />
                        <StatTile label="Updated" value={job.updated} icon="refresh" tone="info" hint="Already in Kavach, details refreshed" />
                        <StatTile label="Rejected" value={job.failed} icon="alert" tone={job.failed ? "bad" : "muted"} hint="Skipped, see the list below" />
                    </div>

                    <section className={`${panel} space-y-5 p-6`}>
                        <OutcomeBar job={job} />
                        {mergedInside > 0 && (
                            <p className="text-xs text-muted">{fmtCount(mergedInside)} received rows are not counted above. They were the same person appearing twice inside one batch and were merged into one.</p>
                        )}
                        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                            <Fact label="Started">{formatWhen(job.createdAt)}</Fact>
                            <Fact label="Finished">{running ? "Not yet" : formatWhen(job.completedAt)}</Fact>
                            <Fact label="Table read">{sourceTable(job.sourceDetail)}</Fact>
                            {job.checkpoint && <Fact label={running ? "Read up to key" : "Last key read"}><span className="font-mono text-xs">{readableCheckpoint(job.checkpoint)}</span></Fact>}
                            <Fact label="Load id">
                                <span className="inline-flex items-center gap-2">
                                    <span className="font-mono text-xs">{job.id}</span>
                                    <button type="button" onClick={copyId} aria-label="Copy load id" className="text-muted hover:text-ink">
                                        <Icon name={copied ? "check" : "copy"} className="h-4 w-4" />
                                    </button>
                                </span>
                            </Fact>
                        </dl>
                    </section>

                    {job.failed > 0 && <FailureTable jobId={job.id} total={job.failed} dataSourceId={job.dataSourceId} />}
                </>
            )}
        </div>
    );
}
