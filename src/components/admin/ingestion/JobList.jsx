import { useMemo, useState } from "react";
import { formatWhen } from "../../../utils/bulkImport.js";
import { CHANNEL_LABEL, JOB_STATUSES, SHOW_PROVIDER_KEYS, fmtCount } from "../../../utils/ingestion.js";
import { panel } from "../../shared/ui.js";
import { JobBadge } from "./Badges.jsx";

const select = "mt-1.5 h-10 w-full min-w-[12rem] rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-focus/40";

export default function JobList({ jobs, loading, query, onOpen, onStart }) {
    const [status, setStatus] = useState("");

    const shown = useMemo(() => {
        const q = String(query || "").trim().toLowerCase();
        return jobs.filter((j) => (!status || j.status === status) && (!q || `${j.sourceSystem} ${j.id}`.toLowerCase().includes(q)));
    }, [jobs, status, query]);

    return (
        <section className={`${panel} p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold">Loads</h2>
                    <p className="mt-0.5 text-xs text-muted">Every load, newest first. Open one to see what was added and what was rejected.</p>
                </div>
                <label className="block text-xs font-semibold text-ink-2">
                    Status
                    <select value={status} onChange={(e) => setStatus(e.target.value)} className={select}>
                        <option value="">Any</option>
                        {JOB_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                </label>
            </div>

            {loading ? (
                <div className="mt-4 space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-12 pg-shimmer rounded-xl" />)}</div>
            ) : shown.length === 0 ? (
                <div className="py-14 text-center">
                    <p className="text-sm font-semibold text-ink">{jobs.length === 0 ? "No loads yet" : "No loads match"}</p>
                    <p className="mx-auto mt-1 max-w-sm text-xs text-muted">
                        {jobs.length === 0 ? (SHOW_PROVIDER_KEYS ? "Start one from a connected database, or give a system a key so it can push people to Kavach." : "Start one from a connected database.") : "Try another status."}
                    </p>
                    {jobs.length === 0 && onStart && (
                        <button type="button" onClick={onStart} className="mt-3 text-sm font-semibold text-brand-ink hover:underline">Load from a database</button>
                    )}
                </div>
            ) : (
                <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-sm">
                        <thead>
                            <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                                <th className="py-2 pr-3 font-semibold">Source</th>
                                <th className="py-2 pr-3 font-semibold">Started</th>
                                <th className="py-2 pr-3 text-right font-semibold">Received</th>
                                <th className="py-2 pr-3 text-right font-semibold">Added</th>
                                <th className="py-2 pr-3 text-right font-semibold">Updated</th>
                                <th className="py-2 pr-3 text-right font-semibold">Rejected</th>
                                <th className="py-2 font-semibold">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((j) => (
                                <tr key={j.id} onClick={() => onOpen(j.id)} className="cursor-pointer border-b border-line transition last:border-0 hover:bg-soft">
                                    <td className="py-3 pr-3">
                                        <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(j.id); }} className="text-left font-medium text-brand-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                                            {j.sourceSystem || "Unnamed source"}
                                        </button>
                                        <p className="text-xs text-muted">{CHANNEL_LABEL[j.channel] ?? j.channel}</p>
                                    </td>
                                    <td className="py-3 pr-3 text-ink-3">{formatWhen(j.createdAt)}</td>
                                    <td className="py-3 pr-3 text-right tabular-nums text-ink-2">{fmtCount(j.received)}</td>
                                    <td className="py-3 pr-3 text-right tabular-nums text-ok-ink">{fmtCount(j.inserted)}</td>
                                    <td className="py-3 pr-3 text-right tabular-nums text-ink-2">{fmtCount(j.updated)}</td>
                                    <td className={`py-3 pr-3 text-right tabular-nums ${j.failed ? "font-semibold text-bad-ink" : "text-ink-3"}`}>{fmtCount(j.failed)}</td>
                                    <td className="py-3"><JobBadge status={j.status} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
