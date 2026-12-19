import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { getIngestionJobs, getIngestionStatus } from "../../api/ingestion.js";
import { canNow } from "../../auth/access.js";
import { AccessDenied } from "../../components/admin/connector/bits.jsx";
import { useDataSources } from "../../components/admin/connector/helpers.js";
import { isApiBridge } from "../../api/connector.js";
import CredentialsCard from "../../components/admin/ingestion/CredentialsCard.jsx";
import DirectDbCard from "../../components/admin/ingestion/DirectDbCard.jsx";
import HowToSend from "../../components/admin/ingestion/HowToSend.jsx";
import JobDetail from "../../components/admin/ingestion/JobDetail.jsx";
import JobList from "../../components/admin/ingestion/JobList.jsx";
import PipelineStatus from "../../components/admin/ingestion/PipelineStatus.jsx";
import Alert from "../../components/shared/Alert.jsx";
import Icon from "../../components/shared/Icon.jsx";
import { ghostBtn } from "../../components/shared/ui.js";
import { SHOW_PROVIDER_KEYS, isRunning } from "../../utils/ingestion.js";

const TABS = [
    ["jobs", "Loads", ["Ingestion.View"]],
    ["direct", "Load from a database", ["Ingestion.Manage"]],
    ...(SHOW_PROVIDER_KEYS ? [["push", "Systems that push people", ["Ingestion.View"]]] : []),
];

export default function DataIngestion() {
    const { query = "" } = useOutletContext() || {};
    const visible = TABS.filter(([, , perm]) => canNow(perm));
    const [picked, setPicked] = useState("jobs");
    const tab = visible.some(([key]) => key === picked) ? picked : visible[0]?.[0];

    const [activeId, setActiveId] = useState(null);
    const [notice, setNotice] = useState("");

    const [status, setStatus] = useState(null);
    const [statusError, setStatusError] = useState("");
    const [jobs, setJobs] = useState([]);
    const [jobsLoading, setJobsLoading] = useState(true);
    const [jobsError, setJobsError] = useState("");
    const [refreshing, setRefreshing] = useState(false);
    const sources = useDataSources();

    const applyStatus = useCallback((res) => {
        if (res.ok) {
            setStatus(res.data);
            setStatusError("");
        } else {
            setStatusError(res.error);
        }
    }, []);

    const applyJobs = useCallback((res) => {
        if (res.ok) {
            setJobs(res.data);
            setJobsError("");
        } else {
            setJobsError(res.error);
        }
        setJobsLoading(false);
        setRefreshing(false);
    }, []);

    const load = useCallback(async () => {
        setRefreshing(true);
        const [s, j] = await Promise.all([getIngestionStatus(), getIngestionJobs()]);
        applyStatus(s);
        applyJobs(j);
    }, [applyStatus, applyJobs]);

    useEffect(() => {
        let active = true;
        Promise.all([getIngestionStatus(), getIngestionJobs()]).then(([s, j]) => {
            if (!active) return;
            applyStatus(s);
            applyJobs(j);
        });
        return () => {
            active = false;
        };
    }, [applyStatus, applyJobs]);

    const anyRunning = jobs.some((j) => isRunning(j.status));
    useEffect(() => {
        if (!anyRunning || activeId) return undefined;
        let active = true;
        const timer = setInterval(async () => {
            const j = await getIngestionJobs();
            if (!active) return;
            applyJobs(j);
        }, 5000);
        return () => {
            active = false;
            clearInterval(timer);
        };
    }, [anyRunning, activeId, applyJobs]);

    useEffect(() => {
        if (activeId) return undefined;
        let active = true;
        const timer = setInterval(async () => {
            if (document.hidden) return;
            const s = await getIngestionStatus();
            if (active && s.ok) applyStatus(s);
        }, 3000);
        return () => {
            active = false;
            clearInterval(timer);
        };
    }, [activeId, applyStatus]);

    const started = (job) => {
        setNotice(`Loading from ${job.sourceSystem || "the data source"} has started.`);
        setPicked("jobs");
        setActiveId(job.id);
        load();
    };

    const closeDetail = () => {
        setActiveId(null);
        load();
    };

    if (activeId) return <JobDetail key={activeId} jobId={activeId} onBack={closeDetail} />;

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">Data ingestion</h1>
                    <p className="mt-1.5 max-w-3xl text-[15px] text-ink-3">Bring in lakhs or crores of people from a customer's own system. Kavach checks every row, saves it safely first, and then adds or updates the data principals. Use Bulk import for smaller CSV files.</p>
                </div>
                <button type="button" onClick={load} disabled={refreshing} className={ghostBtn}>
                    <Icon name="refresh" className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                    {refreshing ? "Refreshing..." : "Refresh"}
                </button>
            </header>

            <PipelineStatus status={status} error={statusError} onRetry={load} />

            {notice && (
                <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setNotice("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>
                    {notice}
                </Alert>
            )}

            <div className="flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Sections">
                {visible.map(([key, label]) => (
                    <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setPicked(key)} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold transition ${tab === key ? "border-brand text-brand-ink" : "border-transparent text-ink-3 hover:text-ink"}`}>
                        {label}
                    </button>
                ))}
            </div>

            {!visible.length && <div className="rounded-2xl border border-line bg-surface"><AccessDenied>Your role does not include a Data ingestion permission (View Ingestion Jobs or Manage Ingestion). Ask an administrator to add it in Roles &amp; permissions.</AccessDenied></div>}

            {tab === "jobs" && (
                <>
                    {jobsError && <Alert action={<button type="button" onClick={load} className="shrink-0 font-semibold underline">Retry</button>}>{jobsError}</Alert>}
                    <JobList jobs={jobs} loading={jobsLoading} query={query} onOpen={(id) => { setActiveId(id); setNotice(""); }} onStart={canNow(["Ingestion.Manage"]) ? () => setPicked("direct") : undefined} />
                </>
            )}
            {tab === "direct" && <DirectDbCard sources={sources} ready={status?.ready === true} reason={status?.reason || statusError} checking={!status && !statusError} onStarted={started} />}
            {SHOW_PROVIDER_KEYS && tab === "push" && (
                <>
                    <CredentialsCard sources={sources.rows.filter((s) => isApiBridge(s.mode))} />
                    <HowToSend />
                </>
            )}
        </div>
    );
}
