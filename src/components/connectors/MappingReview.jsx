import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { acceptHighConfidence, acceptSuggestion, downloadSuggestionsCsv, FIELD_LABEL, generateSuggestions, getSuggestions, importSuggestionsCsv, rejectSuggestion, reopenSuggestion, setLookupKey, STATUS, TIER } from "../../api/tableInventory.js";
import { getVersionStatus } from "../../api/mappingVersions.js";
import { canNow } from "../../auth/access.js";
import Alert from "../shared/Alert.jsx";
import SubmitModal from "../admin/connector/SubmitModal.jsx";
import { field, ghostBtn, panel } from "../shared/ui.js";

const TIER_UI = { [TIER.High]: ["High", "bg-ok-soft text-ok-ink"], [TIER.Medium]: ["Medium", "bg-warn-soft text-warn-ink"], [TIER.Low]: ["Low", "bg-subtle text-muted"] };

function Stat({ label, value }) {
    return (
        <div className="rounded-xl bg-soft px-4 py-3.5">
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-1 text-[28px] font-semibold leading-none text-ink">{value}</p>
        </div>
    );
}

// Loads and edits the column suggestions of ONE data source (/api/ColumnSuggestions).
export default function MappingReview({ dataSourceId, sourceName = "", onOpenInventory }) {
    const manage = canNow(["Mapping.Manage"]);
    const [data, setData] = useState({ summary: null, tables: [], items: [] });
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState("");
    const [msg, setMsg] = useState(null);
    const [open, setOpen] = useState(null);
    const [keys, setKeys] = useState({});
    const fileRef = useRef(null);
    const [submitOpen, setSubmitOpen] = useState(false);
    const [pending, setPending] = useState(null); // version already waiting for the DPO, if any

    const load = useCallback(async () => {
        const res = await getSuggestions(dataSourceId);
        if (res.ok) setData({ summary: res.data.summary, tables: res.data.tables || [], items: res.data.items || [] });
        else setMsg({ tone: "error", text: res.error || "Could not load the suggestions." });
        setLoading(false);
    }, [dataSourceId]);

    useEffect(() => {
        let on = true;
        getSuggestions(dataSourceId).then((res) => {
            if (!on) return;
            if (res.ok) setData({ summary: res.data.summary, tables: res.data.tables || [], items: res.data.items || [] });
            else setMsg({ tone: "error", text: res.error || "Could not load the suggestions." });
            setLoading(false);
        });
        return () => { on = false; };
    }, [dataSourceId]);

    useEffect(() => {
        let on = true;
        getVersionStatus(dataSourceId).then((res) => { if (on && res.ok) setPending(res.data.pending); });
        return () => { on = false; };
    }, [dataSourceId]);

    // Runs one API call, shows its result text, then reloads the list.
    const act = async (name, call, okText) => {
        setBusy(name); setMsg(null);
        const res = await call();
        if (!res.ok) setMsg({ tone: "error", text: res.error || "That did not work." });
        else { setMsg({ tone: "success", text: okText ? okText(res.data) : "Done." }); await load(); }
        setBusy("");
        return res;
    };

    const generate = () => act("gen", () => generateSuggestions(dataSourceId), (d) => `${d.suggestions} column suggestions from ${d.tablesProcessed} tables (${d.newSuggestions} new).`);
    const acceptHigh = () => act("high", () => acceptHighConfidence(dataSourceId), (d) => `Accepted ${d.accepted}. Skipped ${d.skippedNoLookupKey} (table has no lookup key). Failed ${d.failed}.${d.errors?.length ? ` ${d.errors[0]}` : ""}`);
    const accept = async (i) => { await act(`a${i.id}`, () => acceptSuggestion(i.id), () => "Suggestion accepted."); setOpen(null); };
    const reject = async (i) => { await act(`r${i.id}`, () => rejectSuggestion(i.id), () => "Suggestion rejected."); setOpen(null); };
    const reopen = (i) => act(`o${i.id}`, () => reopenSuggestion(i.id), () => "Moved back to review.");
    const saveKey = (t) => act(`k${t.tableScopeId}`, () => setLookupKey(t.tableScopeId, keys[t.tableScopeId] || ""), () => `Lookup key set for ${t.tableName}.`);
    const doExport = async () => { setBusy("exp"); const r = await downloadSuggestionsCsv(dataSourceId); setMsg(r.ok ? { tone: "success", text: "CSV downloaded. Fill the Decision column with ACCEPT or REJECT and import it back." } : { tone: "error", text: r.error }); setBusy(""); };
    const doImport = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) await act("imp", () => importSuggestionsCsv(dataSourceId, file), (d) => `Imported: ${d.accepted} accepted, ${d.rejected} rejected, ${d.skipped} skipped.${d.errors?.length ? ` Line ${d.errors[0].line}: ${d.errors[0].message}` : ""}`);
    };

    const s = data.summary;
    const off = !!busy || !manage;
    const needKey = data.tables.filter((t) => !t.lookupKeyConfirmed);

    return (
        <section className={`${panel} p-5 sm:p-6`} aria-labelledby="mr-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="mr-title" className="flex items-center gap-2.5 text-base font-semibold text-ink">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" /></svg>
                    Mapping review{sourceName ? `, ${sourceName}` : ""}
                </h2>
                {s && <p className="text-sm text-muted">{s.tablesInScope} tables in scope{s.tablesWithoutLookupKey > 0 ? `, ${s.tablesWithoutLookupKey} without a lookup key` : ""}</p>}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Tables in scope" value={s?.tablesInScope ?? 0} />
                <Stat label="Suggested" value={s?.total ?? 0} />
                <Stat label="Accepted" value={s?.accepted ?? 0} />
                <Stat label="Need review" value={s?.open ?? 0} />
            </div>

            {msg && <div className="mt-4"><Alert tone={msg.tone} action={msg.tone === "success" && msg.text.includes("Mapping approval") ? <Link to="/dashboard/connectors?tab=versions" className="shrink-0 font-semibold underline">Open Mapping approval</Link> : null}>{msg.text}</Alert></div>}

            {needKey.length > 0 && (
                <div className="mt-4 rounded-xl border border-line bg-soft p-4">
                    <p className="text-sm font-semibold text-ink">Lookup key needed</p>
                    <p className="mt-0.5 text-[13px] text-muted">Each table needs the column that identifies the person before its suggestions can be accepted.</p>
                    <div className="mt-3 space-y-2">
                        {needKey.map((t) => (
                            <div key={t.tableScopeId} className="flex flex-wrap items-center gap-2">
                                <span className="w-44 truncate font-mono text-[13px] text-ink">{t.tableName}</span>
                                <input className={`${field} !mt-0 !w-52 !py-2`} placeholder={t.lookupKeyColumn || "column name"} value={keys[t.tableScopeId] ?? ""} onChange={(e) => setKeys((k) => ({ ...k, [t.tableScopeId]: e.target.value }))} disabled={off} />
                                <button type="button" className={`${ghostBtn} !px-3 !py-2`} disabled={off || !(keys[t.tableScopeId] || "").trim()} onClick={() => saveKey(t)}>Set key</button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                    <thead><tr className="border-b border-line text-muted">
                        <th className="py-3 pr-4 font-normal">Source column</th><th className="py-3 pr-4 font-normal">Suggested Kavach field</th>
                        <th className="py-3 pr-4 font-normal">Confidence</th><th className="py-3 font-normal">Decision</th>
                    </tr></thead>
                    <tbody>
                        {data.items.map((i) => {
                            const [lv, cls] = TIER_UI[i.tier] || TIER_UI[TIER.Low];
                            return (
                                <tr key={i.id} className="border-b border-line last:border-0">
                                    <td className="py-3 pr-4 font-mono text-[13px] font-medium text-ink">{i.tableName}.{i.columnName}{i.isMissing && <span className="ml-2 font-sans text-xs text-bad-ink">missing</span>}</td>
                                    <td className="py-3 pr-4 text-ink-2" title={i.reasons?.join(", ")}>{FIELD_LABEL[i.suggestedField] ?? "Other"}</td>
                                    <td className="py-3 pr-4"><span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-medium ${cls}`}>{i.confidence}% {lv}</span></td>
                                    <td className="py-2.5">
                                        {i.status === STATUS.Accepted ? <span className="inline-flex rounded-full bg-ok-soft px-3 py-1.5 text-[13px] font-medium text-ok-ink">Accepted</span>
                                            : i.status === STATUS.Rejected ? <button type="button" className={`${ghostBtn} !px-4 !py-2`} disabled={off} onClick={() => reopen(i)} title={i.rejectionReason || undefined}>Rejected · Reopen</button>
                                                : open === i.id ? (
                                                    <div className="flex gap-1.5">
                                                        <button type="button" className={`${ghostBtn} !px-3 !py-2 !text-ok-ink`} disabled={off} onClick={() => accept(i)}>Accept</button>
                                                        <button type="button" className={`${ghostBtn} !px-3 !py-2`} disabled={off} onClick={() => reject(i)}>Reject</button>
                                                    </div>
                                                ) : <button type="button" className={`${ghostBtn} !px-5 !py-2.5`} disabled={off} onClick={() => setOpen(i.id)}>Review</button>}
                                    </td>
                                </tr>
                            );
                        })}
                        {!data.items.length && <tr><td colSpan={4} className="py-8 text-center text-muted">{loading ? "Loading..." : (
                            <>No column suggestions yet. Decide the scope of the tables first{onOpenInventory && <> (<button type="button" onClick={onOpenInventory} className="font-semibold text-brand-ink underline">Table inventory</button>)</>}, then press Generate suggestions.</>
                        )}</td></tr>}
                    </tbody>
                </table>
            </div>

            {s && <p className="mt-4 text-sm text-muted">Showing {data.items.length} suggestions. High {s.high}, Medium {s.medium}, Low {s.low}. Rejected {s.rejected}.</p>}
            {pending && <div className="mt-4"><Alert tone="warning" action={<Link to="/dashboard/connectors?tab=versions" className="shrink-0 font-semibold underline">Open Mapping approval</Link>}>Version {pending.versionNumber} is already waiting for DPO approval. You can send a new one after it is approved, rejected or withdrawn.</Alert></div>}
            <div className="mt-4 flex flex-wrap gap-2.5">
                <button type="button" className={ghostBtn} disabled={off} onClick={generate}>{busy === "gen" ? "Reading columns..." : "Generate suggestions"}</button>
                <button type="button" className={ghostBtn} disabled={off || !data.items.length} onClick={acceptHigh}>Accept all high confidence</button>
                <button type="button" className={ghostBtn} disabled={!!busy || !data.items.length} onClick={doExport}>Export to Excel</button>
                <button type="button" className={ghostBtn} disabled={off || !data.items.length} onClick={() => fileRef.current?.click()}>Import CSV</button>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={doImport} />
                <button type="button" className={ghostBtn} disabled={off || !!pending} title={pending ? `Version ${pending.versionNumber} is already waiting for approval` : undefined} onClick={() => setSubmitOpen(true)}>Send to DPO for approval ↗</button>
            </div>
        {submitOpen && <SubmitModal dataSourceId={dataSourceId} onClose={() => setSubmitOpen(false)} onSubmitted={(v) => { setSubmitOpen(false); setPending(v); setMsg({ tone: "success", text: `Version ${v.versionNumber} sent for approval. Approvers are notified and can review it under Mapping approvals.` }); }} />}
        </section>
    );
}
