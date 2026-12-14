import { useMemo, useState } from "react";
import { CATEGORY, DECISION } from "../../api/tableInventory.js";
import { field, ghostBtn, panel } from "../shared/ui.js";

const KIND = {
    [CATEGORY.DirectPersonal]: { label: "Direct personal", cls: "bg-bad-soft text-bad-ink" },
    [CATEGORY.LinkedPersonal]: { label: "Linked personal", cls: "bg-warn-soft text-warn-ink" },
    [CATEGORY.NonPersonal]: { label: "Non-personal", cls: "bg-subtle text-muted" },
    [CATEGORY.Unknown]: { label: "Unknown", cls: "bg-subtle text-muted" },
};
const FILTERS = [["all", "All"], [CATEGORY.DirectPersonal, "Direct personal"], [CATEGORY.LinkedPersonal, "Linked personal"], [CATEGORY.NonPersonal, "Non-personal"], ["undecided", "Not decided"]];
const rowsText = (n) => (n == null ? "rows unknown" : `${n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : n} rows`);

function Stat({ label, value }) {
    return (
        <div className="rounded-xl bg-soft px-4 py-3.5">
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-1 text-[28px] font-semibold leading-none text-ink">{value}</p>
        </div>
    );
}

// summary / items come from GET /api/TableInventory. onDecide(item, decision, reason) must return an error text or "".
export default function TableInventory({ summary, items = [], orgName = "", scannedAt = "", canDecide = true, busy = false, onDecide, onAcceptAll, onContinue }) {
    const [filter, setFilter] = useState("all");
    const [open, setOpen] = useState(null);      // table id whose choice is showing
    const [outId, setOutId] = useState(null);    // table id asking for an out-of-scope reason
    const [reason, setReason] = useState("");
    const [err, setErr] = useState("");

    const s = summary || {};
    const rows = useMemo(() => items.filter((t) => (filter === "all" ? true : filter === "undecided" ? t.decision === DECISION.Pending : t.suggestedCategory === filter)), [items, filter]);

    const save = async (t, decision, why) => {
        setErr("");
        const e = await onDecide?.(t, decision, why);
        if (e) { setErr(e); return; }
        setOpen(null); setOutId(null); setReason("");
    };
    const label = (t) => (t.decision === DECISION.InScope ? "In scope" : t.decision === DECISION.OutOfScope ? "Out of scope" : "Decide");

    return (
        <section className={`${panel} p-5 sm:p-6`} aria-labelledby="ti-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="ti-title" className="flex items-center gap-2.5 text-lg font-semibold text-ink">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M3 9h18M3 15h18M9 3v18" /></svg>
                    Table inventory
                </h2>
                {items.length > 0 && <p className="text-sm text-muted">{[orgName, scannedAt && `scanned ${scannedAt}`].filter(Boolean).join(", ")}</p>}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Tables found" value={s.total ?? 0} />
                <Stat label="Direct personal" value={s.directPersonal ?? 0} />
                <Stat label="Linked personal" value={s.linkedPersonal ?? 0} />
                <Stat label="In scope" value={s.inScope ?? 0} />
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5" role="tablist" aria-label="Filter tables">
                {FILTERS.map(([k, l]) => (
                    <button key={String(k)} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={`${ghostBtn} !px-4 !py-2 ${filter === k ? "!border-brand !text-brand-ink" : ""}`}>{l}</button>
                ))}
            </div>

            {err && <p role="alert" className="mt-3 text-sm font-medium text-bad-ink">{err}</p>}

            <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                    <thead><tr className="border-b border-line text-muted">
                        <th className="py-3 pr-4 font-normal">Table</th><th className="py-3 pr-4 font-normal">Kavach suggestion</th>
                        <th className="py-3 pr-4 font-normal">Why</th><th className="py-3 font-normal">Scope</th>
                    </tr></thead>
                    <tbody>
                        {rows.map((t) => {
                            const k = KIND[t.suggestedCategory] || KIND[CATEGORY.Unknown];
                            return (
                                <tr key={t.id} className="border-b border-line last:border-0">
                                    <td className="py-3 pr-4">
                                        <p className="font-mono text-[15px] font-semibold text-ink">{t.tableName}</p>
                                        <p className="text-[13px] text-muted">{t.dataSourceName}, {rowsText(t.approxRowCount)}</p>
                                    </td>
                                    <td className="py-3 pr-4 align-top pt-3.5">
                                        <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-medium ${k.cls}`}>{k.label}</span>
                                        {t.sensitivity === 1 && <p className="mt-1 text-xs font-medium text-bad-ink">High sensitivity</p>}
                                        {t.isPossibleBackup && <p className="mt-1 text-xs text-warn-ink">Possible backup copy</p>}
                                    </td>
                                    <td className="py-3 pr-4 align-top pt-3.5 text-ink-3">
                                        {t.reasons?.length ? t.reasons.join(", ") : t.personalColumns?.join(", ") || "-"}
                                        {t.needsReReview && <p className="mt-1 text-xs font-medium text-warn-ink">Table changed since your decision. Review again.</p>}
                                        {t.isMissingInLatestScan && <p className="mt-1 text-xs text-bad-ink">Not found in the latest scan.</p>}
                                        {t.decision === DECISION.OutOfScope && t.exclusionReason && <p className="mt-1 text-xs text-muted">Reason: {t.exclusionReason}</p>}
                                    </td>
                                    <td className="py-3 align-top">
                                        {outId === t.id ? (
                                            <div className="flex min-w-[220px] flex-col gap-1.5">
                                                <input className={`${field} !mt-0 !py-2`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why out of scope? (5+ characters)" maxLength={500} autoFocus />
                                                <div className="flex gap-1.5">
                                                    <button type="button" className={`${ghostBtn} !px-3 !py-2`} disabled={busy} onClick={() => save(t, DECISION.OutOfScope, reason)}>Save</button>
                                                    <button type="button" className={`${ghostBtn} !px-3 !py-2`} onClick={() => { setOutId(null); setReason(""); }}>Cancel</button>
                                                </div>
                                            </div>
                                        ) : open === t.id ? (
                                            <div className="flex flex-wrap gap-1.5">
                                                <button type="button" className={`${ghostBtn} !px-3 !py-2 !text-ok-ink`} disabled={busy} onClick={() => save(t, DECISION.InScope)}>In scope</button>
                                                <button type="button" className={`${ghostBtn} !px-3 !py-2`} onClick={() => { setOutId(t.id); setReason(t.exclusionReason || ""); setOpen(null); }}>Out of scope</button>
                                                {t.decision !== DECISION.Pending && <button type="button" className={`${ghostBtn} !px-3 !py-2`} disabled={busy} onClick={() => save(t, DECISION.Pending)}>Undo</button>}
                                            </div>
                                        ) : (
                                            <button type="button" disabled={!canDecide} title={canDecide ? undefined : "Needs the Mapping.Manage permission"} className={`${ghostBtn} !px-5 !py-2.5`} onClick={() => { setErr(""); setOpen(t.id); }} aria-label={`${label(t)}: scope for ${t.tableName}`}>{label(t)}</button>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                        {!rows.length && <tr><td colSpan={4} className="py-8 text-center text-muted">{items.length ? "No tables in this filter." : "No tables yet. Pick a data source and press Scan tables."}</td></tr>}
                    </tbody>
                </table>
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
                <button type="button" className={ghostBtn} disabled={!items.length || !canDecide || busy} onClick={() => onAcceptAll?.()}>Accept all suggestions</button>
                <button type="button" className={ghostBtn} disabled={!(s.inScope > 0)} onClick={() => onContinue?.()}>Continue to column mapping ↗</button>
            </div>
        </section>
    );
}
