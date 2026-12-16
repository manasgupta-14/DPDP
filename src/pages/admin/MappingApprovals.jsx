import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getPendingVersions, getVersions, versionStatusLabel, versionStatusTone } from "../../api/mappingVersions.js";
import { canNow } from "../../auth/access.js";
import { formatDate } from "../../utils/breach.js";
import Alert from "../../components/shared/Alert.jsx";
import { ghostBtn, panel } from "../../components/shared/ui.js";
import { AccessDenied, Empty, ErrorState, Pill, Shimmer, td, th } from "../../components/admin/connector/bits.jsx";
import { useDataSources } from "../../components/admin/connector/helpers.js";
import VersionDetail, { PENDING } from "../../components/admin/connector/VersionDetail.jsx";

const FILTERS = [
    ["pending", "Waiting for approval"],
    ["decided", "Decided"],
    ["all", "All versions"],
];

export default function MappingApprovals() {
    const canApprove = canNow(["Mapping.Approve"]);
    const canManage = canNow(["Mapping.Manage"]);
    const sources = useDataSources();
    const [state, setState] = useState({ loading: true, rows: [], error: "" });
    const [filter, setFilter] = useState("pending");
    const [params, setParams] = useSearchParams(); // ?version=<id> opens it (used by the bell)
    const openId = params.get("version") || "";
    const setOpenId = (id) => setParams(id ? { version: id } : {}, { replace: true });
    const [inbox, setInbox] = useState({ loading: canApprove, rows: null, error: "" });
    const [stamp, setStamp] = useState(0);

    useEffect(() => {
        if (sources.loading) return undefined;
        let active = true;
        Promise.all(sources.rows.map(async (src) => ({ src, res: await getVersions(src.id) }))).then((results) => {
            if (!active) return;
            const rows = results.flatMap(({ src, res }) => (res.ok ? res.data.map((v) => ({ ...v, sourceName: src.name })) : []));
            const failed = results.find(({ res }) => !res.ok);
            rows.sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
            setState({ loading: false, rows, error: failed ? failed.res.error : "" });
        });
        return () => { active = false; };
    }, [sources.loading, sources.rows, stamp]);

    useEffect(() => {
        if (!canApprove) return undefined;
        let active = true;
        getPendingVersions().then((res) => {
            if (active) setInbox(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: null, error: res.error });
        });
        return () => { active = false; };
    }, [canApprove, stamp]);

    // Approvers: the pending endpoint is the source of truth. Others: derived from each source's history.
    const waiting = useMemo(() => inbox.rows ?? state.rows.filter((v) => v.status === PENDING), [inbox.rows, state.rows]);
    const shown = useMemo(() => {
        if (filter === "pending") return waiting;
        if (filter === "decided") return state.rows.filter((v) => v.status !== PENDING);
        return state.rows;
    }, [filter, state.rows, waiting]);
    const loading = filter === "pending" && canApprove ? inbox.loading || (!inbox.rows && state.loading) : state.loading || sources.loading;

    const refresh = () => { sources.reload(); setStamp((n) => n + 1); };

    if (!canApprove && !canManage) {
        return <div className="rounded-2xl border border-line bg-surface"><AccessDenied>Your role does not include Mapping.Approve or Mapping.Manage. Ask an administrator to add it in Roles &amp; permissions.</AccessDenied></div>;
    }

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">Mapping approvals</h1>
                    <p className="mt-1 max-w-3xl text-sm text-ink-3">Column mappings that an admin has sent to the DPO. Open a version to see what changed, then approve or reject it. Erasure and export jobs only run on the approved version.</p>
                </div>
                <button type="button" onClick={refresh} className={ghostBtn}>Refresh</button>
            </div>

            <ErrorState error={sources.error} onRetry={sources.reload} />
            {state.error && <Alert tone="warning">Some data sources could not be read: {state.error}</Alert>}
            {inbox.error && <Alert tone="warning">The pending list could not be read: {inbox.error}</Alert>}
            {!canApprove && <Alert tone="info">You can see these versions, but only a user with Mapping.Approve can approve or reject them.</Alert>}

            <div className="flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Filter versions">
                {FILTERS.map(([key, label]) => (
                    <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)} className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold transition ${filter === key ? "border-brand text-brand-ink" : "border-transparent text-ink-3 hover:text-ink"}`}>
                        {label}
                        {key === "pending" && waiting.length > 0 && <Pill tone="warn">{waiting.length}</Pill>}
                    </button>
                ))}
            </div>

            <div className={`${panel} overflow-hidden`}>
                {loading ? <Shimmer rows={4} /> : shown.length === 0 ? (
                    <Empty title={filter === "pending" ? "Nothing is waiting for approval" : "No versions here"}>
                        {filter === "pending" ? "When an admin sends a mapping to the DPO it shows up here." : "No mapping versions match this view."}
                    </Empty>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px]">
                            <thead className="bg-soft"><tr><th className={`${th} pl-5`}>Data source</th><th className={th}>Version</th><th className={th}>Status</th><th className={th}>Columns</th><th className={th}>Submitted</th><th className={`${th} pr-5`} /></tr></thead>
                            <tbody className="divide-y divide-line">
                                {shown.map((v) => (
                                    <tr key={v.id} tabIndex={0} role="button" onClick={() => setOpenId(v.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenId(v.id); } }} className="cursor-pointer align-top hover:bg-brand-soft/40 focus-visible:bg-brand-soft/40 focus-visible:outline-none">
                                        <td className={`${td} pl-5 font-semibold text-ink`}>{v.sourceName}</td>
                                        <td className={td}>Version {v.versionNumber}</td>
                                        <td className={td}><Pill tone={versionStatusTone(v.status)}>{versionStatusLabel(v.status)}</Pill></td>
                                        <td className={td}>{v.mappingCount} col · {v.tableCount} tables</td>
                                        <td className={td}>{formatDate(v.submittedAt)}{v.submittedByName && <p className="text-xs text-muted">{v.submittedByName}</p>}</td>
                                        <td className={`${td} pr-5 text-right font-semibold text-brand-ink`}>{v.status === PENDING && canApprove && v.canApprove !== false ? "Review and decide" : "Open"}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <p className="text-xs text-muted">Need to send new mappings? Do it from <Link to="/dashboard/connectors?tab=mappings" className="font-semibold text-brand-ink hover:underline">Data connectors</Link>.</p>

            {openId && <VersionDetail id={openId} canManage={canManage} canApprove={canApprove} onClose={() => setOpenId("")} onChanged={refresh} />}
        </div>
    );
}
