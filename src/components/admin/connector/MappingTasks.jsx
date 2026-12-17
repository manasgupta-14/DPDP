import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getPendingVersions } from "../../../api/mappingVersions.js";
import { canNow } from "../../../auth/access.js";
import { formatDate } from "../../../utils/breach.js";
import Icon from "../../shared/Icon.jsx";
import { panel, primaryBtn } from "../../shared/ui.js";

// "My Tasks" card list for DPO / approvers: mapping versions waiting for THIS person's approval.
// Same source as the notification bell (GET /api/MappingVersions/pending), so both always agree.
// onCount(n) lets the page know whether anything is shown (to hide the "all caught up" message).
export default function MappingTasks({ onCount }) {
    const allowed = canNow(["Mapping.Approve"]);
    const [items, setItems] = useState([]);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!allowed) return undefined;
        let active = true;
        const run = () => getPendingVersions().then((res) => {
            if (!active) return;
            if (res.ok) {
                const mine = res.data.filter((v) => v.id && v.canApprove); // the submitter cannot approve their own version
                setItems(mine);
                setError("");
                onCount?.(mine.length);
            } else if (!res.denied) {
                setError(res.error || "Could not load mapping approvals.");
            }
        });
        run();
        const onVisible = () => { if (document.visibilityState === "visible") run(); };
        document.addEventListener("visibilitychange", onVisible);
        return () => { active = false; document.removeEventListener("visibilitychange", onVisible); };
    }, [allowed, onCount]);

    if (!allowed || (!items.length && !error)) return null;

    return (
        <section className="space-y-3" aria-label="Mapping approvals">
            <h2 className="text-sm font-semibold text-ink-2">Mapping approvals waiting for you ({items.length})</h2>
            {error && <p className="text-sm text-bad-ink">{error}</p>}
            <ul className="space-y-3">
                {items.map((v) => (
                    <li key={v.id} className={`${panel} p-5`}>
                        <div className="flex items-start gap-3">
                            <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink"><Icon name="clipboardCheck" className="h-5 w-5" /></span>
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-base font-semibold">{v.sourceName || "Data source"} · mapping version {v.versionNumber}</h3>
                                    <span className="rounded-full bg-line px-2.5 py-0.5 text-xs font-semibold text-ink-2">Mapping approval</span>
                                </div>
                                <p className="mt-1.5 text-sm text-ink-3">
                                    {v.mappingCount} columns in {v.tableCount} tables{v.sensitiveCount ? `, ${v.sensitiveCount} sensitive` : ""}.
                                    {v.submitNote ? ` Note: ${v.submitNote}` : ""}
                                </p>
                                <p className="mt-2 text-xs text-muted">
                                    {v.submittedByName ? `Submitted by ${v.submittedByName}` : "Waiting for approval"}{v.submittedAt ? ` · ${formatDate(v.submittedAt)}` : ""}
                                </p>
                                <div className="mt-4">
                                    <Link to={`/dashboard/mapping-approvals?version=${encodeURIComponent(v.id)}`} className={primaryBtn}>Review and decide</Link>
                                </div>
                            </div>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}