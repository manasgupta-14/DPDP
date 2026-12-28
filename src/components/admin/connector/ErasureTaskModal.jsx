import { useEffect, useState } from "react";
import { checkErasureTask, completeErasureTask, getErasureTask } from "../../../api/erasureTasks.js";
import { canNow } from "../../../auth/access.js";
import { formatDate } from "../../../utils/breach.js";
import Modal from "../../shared/Modal.jsx";
import Alert from "../../shared/Alert.jsx";
import { field, ghostBtn, primaryBtn, dangerBtn } from "../../shared/ui.js";
import { ErrorState, Shimmer, lbl, td, th } from "./bits.jsx";

function CheckResult({ check }) {
    if (!check) return null;
    return (
        <Alert tone={check.verified ? "success" : "warning"}>
            {check.message}
            {check.remaining?.map((r) => <span key={`${r.table}.${r.column}`} className="block font-mono text-xs">{r.table}.{r.column}: {r.values} value(s) left</span>)}
        </Alert>
    );
}

export default function ErasureTaskModal({ stepId, onClose, onChanged }) {
    const canRun = canNow(["ComplianceJob.Run"]);
    const [state, setState] = useState({ loading: true, data: null, error: "" });
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState("");
    const [check, setCheck] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        getErasureTask(stepId).then((res) => {
            if (active) setState({ loading: false, data: res.ok ? res.data : null, error: res.ok ? "" : res.error });
        });
        return () => { active = false; };
    }, [stepId]);

    const task = state.data?.task;
    const open = task?.status === "AwaitingAction";

    const run = async (kind) => {
        setBusy(kind);
        setError("");
        const res = kind === "check" ? await checkErasureTask(stepId) : await completeErasureTask(stepId, { note, confirmWithoutCheck: kind === "force" });
        setBusy("");
        if (!res.ok) return setError(res.error);
        if (kind === "check") return setCheck(res.data);
        setCheck(res.data.check);
        if (res.data.completed) {
            setState((s) => ({ ...s, data: { ...s.data, task: { ...s.data.task, status: "Completed" } } }));
            onChanged();
        }
    };

    return (
        <Modal title="Erasure task" onClose={onClose}>
            <div className="space-y-4 rounded-[14px] border border-line bg-surface p-5">
                <h2 className="pr-10 text-lg font-bold text-ink">Erasure task{task?.dataSourceName ? `: ${task.dataSourceName}` : ""}</h2>
                {state.loading && <Shimmer />}
                <ErrorState error={state.error} />
                {task && (
                    <>
                        <p className="text-sm text-ink-3">
                            {[task.principalName || task.principalReference, task.requestReference, task.dueAtUtc && `Due ${formatDate(task.dueAtUtc)}`, `${task.rowsFound} row(s) found`].filter(Boolean).join(" · ")}
                        </p>
                        <Alert tone="info">Kavach does not change the source database. Make these changes in your own system, then mark the task done.</Alert>
                        {!!state.data.keys?.length && <p className="break-all text-sm text-ink-2">Person keys: <span className="font-mono">{state.data.keys.join(", ")}</span></p>}
                        {state.data.tables?.map((t) => (
                            <div key={`${t.schema}.${t.table}`} className="overflow-x-auto rounded-[10px] border border-line">
                                <p className="px-3 py-2 text-sm font-semibold text-ink">{[t.schema, t.table].filter(Boolean).join(".")} <span className="font-normal text-muted">(key {t.keyColumn}, {t.rowsFound} row(s){t.truncated ? ", list cut short" : ""})</span></p>
                                <table className="w-full">
                                    <thead className="border-y border-line bg-subtle"><tr><th className={th}>Column</th><th className={th}>Do this</th><th className={th}>Values</th></tr></thead>
                                    <tbody className="divide-y divide-line">
                                        {t.columns.map((c) => <tr key={c.name}><td className={`${td} font-mono`}>{c.name}</td><td className={td}>{c.action}</td><td className={td}>{c.valuesFound}</td></tr>)}
                                        {t.kept?.map((k) => <tr key={k.name}><td className={`${td} font-mono`}>{k.name}</td><td className={td} colSpan={2}>Keep{k.reason ? `: ${k.reason}` : ""}</td></tr>)}
                                    </tbody>
                                </table>
                            </div>
                        ))}
                        {state.data.notes?.map((n) => <p key={n} className="text-sm text-ink-3">{n}</p>)}
                        {task.note && <p className="text-sm text-ink-2">Note: {task.note}</p>}
                        <CheckResult check={check} />
                        {error && <Alert>{error}</Alert>}
                        {open && canRun && (
                            <label className={lbl}>What was done
                                <textarea className={field} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                            </label>
                        )}
                        {open && (
                            <div className="flex flex-wrap justify-end gap-2">
                                <button type="button" className={ghostBtn} disabled={!!busy} onClick={() => run("check")}>{busy === "check" ? "Checking..." : "Check source"}</button>
                                {canRun && check?.checked === false && <button type="button" className={dangerBtn} disabled={!!busy || !note.trim()} onClick={() => run("force")}>Confirm without check</button>}
                                {canRun && <button type="button" className={primaryBtn} disabled={!!busy} onClick={() => run("done")}>{busy === "done" ? "Verifying..." : "Mark done"}</button>}
                            </div>
                        )}
                    </>
                )}
            </div>
        </Modal>
    );
}
