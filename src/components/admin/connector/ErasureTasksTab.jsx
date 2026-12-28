import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getErasureTasks } from "../../../api/erasureTasks.js";
import { formatDate } from "../../../utils/breach.js";
import { ghostBtn, panel } from "../../shared/ui.js";
import { Empty, ErrorState, Pill, Shimmer, td, th } from "./bits.jsx";
import ErasureTaskModal from "./ErasureTaskModal.jsx";

const PAGE_SIZE = 20;

export default function ErasureTasksTab() {
    const [params, setParams] = useSearchParams();
    const selected = params.get("task");
    const [open, setOpen] = useState(true);
    const [page, setPage] = useState(1);
    const [state, setState] = useState({ loading: true, rows: [], total: 0, error: "" });

    const load = useCallback(() => getErasureTasks({ open, page, pageSize: PAGE_SIZE }), [open, page]);
    const apply = (res) => setState(res.ok ? { loading: false, rows: res.data.rows, total: res.data.total, error: "" } : { loading: false, rows: [], total: 0, error: res.error });

    useEffect(() => {
        let active = true;
        load().then((res) => { if (active) apply(res); });
        return () => { active = false; };
    }, [load]);

    const select = (id) => setParams(id ? { tab: "tasks", task: id } : { tab: "tasks" }, { replace: true });
    const pages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));

    return (
        <div className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
                <h2 className="text-base font-bold text-ink">Erasure tasks <span className="font-normal text-muted">({state.total})</span></h2>
                <select aria-label="Filter tasks" className="rounded-[10px] border border-line bg-surface px-3 py-2 text-sm text-ink" value={open ? "open" : "all"} onChange={(e) => { setOpen(e.target.value === "open"); setPage(1); }}>
                    <option value="open">Waiting for action</option>
                    <option value="all">All tasks</option>
                </select>
            </div>
            <ErrorState error={state.error} onRetry={() => load().then(apply)} />
            {state.loading && <Shimmer />}
            {!state.loading && !state.error && !state.rows.length && <Empty title="No erasure tasks">Tasks appear here when an approved job needs a system owner to erase data.</Empty>}
            {!!state.rows.length && (
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="border-b border-line bg-subtle"><tr><th className={th}>Data source</th><th className={th}>Person</th><th className={th}>Rows</th><th className={th}>Due</th><th className={th}>Status</th><th className={th} /></tr></thead>
                        <tbody className="divide-y divide-line">
                            {state.rows.map((t) => (
                                <tr key={t.stepId}>
                                    <td className={`${td} font-medium`}>{t.dataSourceName || "-"}</td>
                                    <td className={td}>{t.principalName || t.principalReference || "-"}</td>
                                    <td className={td}>{t.rowsFound}</td>
                                    <td className={td}>{t.dueAtUtc ? formatDate(t.dueAtUtc) : "-"}</td>
                                    <td className={td}><Pill tone={t.status === "AwaitingAction" ? "warn" : "ok"}>{t.status === "AwaitingAction" ? "Waiting for action" : t.status}</Pill></td>
                                    <td className={`${td} text-right`}><button type="button" className="font-semibold text-brand-ink" onClick={() => select(t.stepId)}>Open</button></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {pages > 1 && (
                <div className="flex items-center justify-end gap-3 border-t border-line p-3 text-sm text-muted">
                    <button type="button" className={ghostBtn} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                    Page {page} of {pages}
                    <button type="button" className={ghostBtn} disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
                </div>
            )}
            {selected && <ErasureTaskModal key={selected} stepId={selected} onClose={() => select("")} onChanged={() => load().then(apply)} />}
        </div>
    );
}
