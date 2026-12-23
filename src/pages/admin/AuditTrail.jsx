import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { getAuditPage, getAuditSummary } from "../../api/audit.js";
import AuditDetailModal from "../../components/admin/audit/AuditDetailModal.jsx";
import Alert from "../../components/shared/Alert.jsx";
import Icon from "../../components/shared/Icon.jsx";
import { field, ghostBtn, panel } from "../../components/shared/ui.js";
import { ACTION_DOT, ACTION_TONE, OUTCOME_TONE, actionKind, actionVerb, auditToCsv, humanizeAction, humanizeEntity, isSuccess, shortHash } from "../../utils/audit.js";
import StatTile from "../../components/shared/StatTile.jsx";

const PAGE_SIZE = 20;

const when = (d) => (d ? d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" }) : "-");

const byLabel = (a, b) => a.label.localeCompare(b.label);

function ActionBadge({ action }) {
    const kind = actionKind(action);
    return (
        <span title={humanizeAction(action)} className={`inline-flex min-w-[92px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ring-1 ${ACTION_TONE[kind]}`}>
            <i aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${ACTION_DOT[kind]}`} />
            {actionVerb(action) || "Not recorded"}
        </span>
    );
}

function OutcomeBadge({ outcome }) {
    const tone = isSuccess(outcome) ? OUTCOME_TONE.success : OUTCOME_TONE.other;
    return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${tone}`}>{outcome || "-"}</span>;
}

function Skeleton() {
    return (
        <div className="space-y-3 p-5" aria-busy="true">
            {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-11 pg-shimmer rounded-lg" />)}
        </div>
    );
}

const EXPORT_PAGE = 500;
const EXPORT_MAX_PAGES = 20;
const EMPTY_SUMMARY = { counts: { total: 0, create: 0, update: 0, delete: 0, failed: 0 }, tables: [], actions: [], outcomes: [] };

export default function AuditTrail() {
    const { query } = useOutletContext() || { query: "" };
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [summary, setSummary] = useState(EMPTY_SUMMARY);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState("");
    const [action, setAction] = useState("");
    const [table, setTable] = useState("");
    const [outcome, setOutcome] = useState("");
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState(null);
    const [search, setSearch] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    // The top search box: wait until typing stops before asking the server.
    useEffect(() => {
        const q = (query || "").trim();
        const timer = setTimeout(() => {
            setSearch(q);
            setPage(1);
        }, 350);
        return () => clearTimeout(timer);
    }, [query]);

    const filters = useMemo(() => ({ search, action, table, outcome, from, to }), [search, action, table, outcome, from, to]);

    // Only the current page comes from the server.
    useEffect(() => {
        let active = true;
        getAuditPage({ ...filters, page, pageSize: PAGE_SIZE }).then((res) => {
            if (!active) return;
            if (res.ok) {
                setRows(res.data.rows);
                setTotal(res.data.total);
                setError("");
            } else setError(res.error);
            setLoading(false);
            setRefreshing(false);
        });
        return () => { active = false; };
    }, [filters, page, reloadKey]);

    useEffect(() => {
        let active = true;
        getAuditSummary().then((res) => {
            if (active && res.ok) setSummary(res.data);
        });
        return () => { active = false; };
    }, [reloadKey]);

    const load = useCallback(() => {
        setRefreshing(true);
        setReloadKey((k) => k + 1);
    }, []);

    const tables = useMemo(() => summary.tables.map((v) => ({ value: v, label: humanizeEntity(v) })).sort(byLabel), [summary]);
    const actions = useMemo(() => summary.actions.map((v) => ({ value: v, label: humanizeAction(v) })).sort(byLabel), [summary]);
    const outcomes = summary.outcomes;
    const counts = summary.counts;

    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const current = Math.min(page, pages);
    const slice = rows;
    const filtering = !!(action || table || outcome || from || to || search);

    const reset = (setter) => (e) => {
        setter(e.target.value);
        setPage(1);
        setOpen(null);
    };

    const clear = () => {
        setAction("");
        setTable("");
        setOutcome("");
        setFrom("");
        setTo("");
        setPage(1);
        setOpen(null);
    };

    // Export what the filters match, page by page (at most 10,000 rows).
    const exportCsv = async () => {
        setExporting(true);
        const all = [];
        for (let p = 1; p <= EXPORT_MAX_PAGES; p++) {
            const res = await getAuditPage({ ...filters, page: p, pageSize: EXPORT_PAGE });
            if (!res.ok) {
                setError(res.error);
                break;
            }
            all.push(...res.data.rows);
            if (all.length >= res.data.total || res.data.rows.length < EXPORT_PAGE) break;
        }
        setExporting(false);
        if (all.length === 0) return;
        const blob = new Blob([auditToCsv(all)], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const opened = open === null ? null : rows.find((l) => l.id === open) || null;

    const statCount = 3 + (counts.delete > 0 ? 1 : 0) + (counts.failed > 0 ? 1 : 0);

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">Audit trail</h1>
                    <p className="mt-1 text-sm text-ink-3">Every change made to your organisation&rsquo;s data, newest first. Times are shown in your local time zone.</p>
                </div>
                <div className="flex flex-wrap gap-3.5">
                    <button type="button" onClick={load} disabled={loading || refreshing} className={ghostBtn}>
                        <Icon name="refresh" className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                        {refreshing ? "Refreshing..." : "Refresh"}
                    </button>
                    <button type="button" onClick={exportCsv} disabled={total === 0 || exporting} className="inline-flex items-center justify-center gap-2 rounded-xl bg-inverse px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-inverse focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50">
                        {exporting ? "Exporting..." : "Export CSV"}
                    </button>
                </div>
            </div>

            <section aria-label="Summary" className={`grid gap-4 sm:grid-cols-2 ${statCount >= 5 ? "xl:grid-cols-5" : statCount === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
                <StatTile label="Total events" value={counts.total} total={counts.total} icon="audit" tone="info" hint="Every recorded change" />
                <StatTile label="Created" value={counts.create} total={counts.total} icon="plus" tone="ok" colorValue hint="New records added" />
                <StatTile label="Updated" value={counts.update} total={counts.total} icon="refresh" tone="warn" colorValue hint="Records changed" />
                {counts.delete > 0 && <StatTile label="Deleted" value={counts.delete} total={counts.total} icon="trash" tone="bad" colorValue hint="Records removed" />}
                {counts.failed > 0 && <StatTile label="Failed" value={counts.failed} total={counts.total} icon="alert" tone="bad" colorValue hint="Actions that did not complete" />}
            </section>

            <div className={`${panel} overflow-hidden`}>
                <div className="grid grid-cols-2 items-end gap-3 border-b border-line px-4 py-4 sm:flex sm:flex-wrap sm:px-5">
                    <label className="text-xs font-medium text-ink-3">
                        Action
                        <select value={action} onChange={reset(setAction)} className={`${field} mt-1 w-full min-w-[140px] py-2 sm:w-auto`}>
                            <option value="">All actions</option>
                            {actions.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                        </select>
                    </label>
                    <label className="text-xs font-medium text-ink-3">
                        Entity
                        <select value={table} onChange={reset(setTable)} className={`${field} mt-1 w-full min-w-[160px] py-2 sm:w-auto`}>
                            <option value="">All entities</option>
                            {tables.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </select>
                    </label>
                    <label className="text-xs font-medium text-ink-3">
                        Outcome
                        <select value={outcome} onChange={reset(setOutcome)} className={`${field} mt-1 w-full min-w-[140px] py-2 sm:w-auto`}>
                            <option value="">All outcomes</option>
                            {outcomes.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                    </label>
                    <label className="text-xs font-medium text-ink-3">
                        From
                        <input type="date" value={from} max={to || undefined} onChange={reset(setFrom)} className={`${field} mt-1 py-2`} />
                    </label>
                    <label className="text-xs font-medium text-ink-3">
                        To
                        <input type="date" value={to} min={from || undefined} onChange={reset(setTo)} className={`${field} mt-1 py-2`} />
                    </label>
                    {filtering && <button type="button" onClick={clear} className="pb-2.5 text-sm font-semibold text-brand-ink hover:underline">Clear filters</button>}
                    <p className="pb-2.5 text-xs text-muted sm:ml-auto">Showing {total.toLocaleString()} of {counts.total.toLocaleString()}</p>
                </div>

                {error && (
                    <div className="p-4">
                        <Alert action={<button type="button" onClick={load} className="shrink-0 font-semibold underline">Retry</button>}>{error}</Alert>
                    </div>
                )}

                {loading ? (
                    <Skeleton />
                ) : total === 0 && !error ? (
                    <div className="px-5 py-12 text-center">
                        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand-ink"><Icon name="audit" className="h-6 w-6" /></span>
                        <p className="mt-3 font-semibold text-ink">{!filtering ? "No audit events yet" : "No events match these filters"}</p>
                        <p className="mt-1 text-sm text-ink-3">{!filtering ? "Changes to your organisation's data will be recorded here." : "Try a different action, record type or date range."}</p>
                    </div>
                ) : (
                    <>
                    <ul className="divide-y divide-line md:hidden" aria-label="Audit events">
                        {slice.map((l) => (
                            <li key={l.id}>
                                <button type="button" onClick={() => setOpen(l.id)} aria-haspopup="dialog" className="block w-full space-y-2 px-4 py-3.5 text-left transition hover:bg-soft focus:outline-none focus-visible:bg-soft">
                                    <div className="flex items-center justify-between gap-2">
                                        <ActionBadge action={l.action} />
                                        <OutcomeBadge outcome={l.outcome} />
                                    </div>
                                    <p className="text-sm font-semibold text-ink">{l.entityType || "-"}<span className="ml-2 font-mono text-[11px] font-normal text-muted">#{l.seq ?? "-"}</span></p>
                                    <p className="text-xs text-ink-3">{l.actorEmail || "System"}{l.actorRole ? ` · ${l.actorRole}` : ""}</p>
                                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-muted">
                                        <span>{when(l.time)}</span>
                                        <span className="font-mono">{l.ip || "IP not recorded"}</span>
                                    </div>
                                </button>
                            </li>
                        ))}
                    </ul>
                    <div className="hidden overflow-x-auto md:block">
                        <table className="w-full min-w-[1040px] text-left text-sm">
                            <thead className="bg-soft text-xs uppercase tracking-wider text-muted">
                                <tr>
                                    <th className="px-5 py-3">Seq</th>
                                    <th className="px-3 py-3">When</th>
                                    <th className="px-3 py-3">Action</th>
                                    <th className="px-3 py-3">Entity</th>
                                    <th className="px-3 py-3">Actor</th>
                                    <th className="px-3 py-3">Outcome</th>
                                    <th className="px-3 py-3">IP address</th>
                                    <th className="px-3 py-3">Entry hash</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                                {slice.map((l) => (
                                    <tr key={l.id} onClick={() => setOpen(l.id)} className="cursor-pointer hover:bg-soft">
                                        <td className="whitespace-nowrap px-5 py-3">
                                            <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(l.id); }} aria-haspopup="dialog" aria-label={`View details for event ${l.seq}`} className="rounded-md text-left font-mono text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                                                {l.seq ?? "-"}
                                            </button>
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-3 text-ink-2">{when(l.time)}</td>
                                        <td className="px-3 py-3"><ActionBadge action={l.action} /></td>
                                        <td className="px-3 py-3">
                                            <p className="font-medium text-ink">{l.entityType || "-"}</p>
                                            {l.entityId && <p className="max-w-[220px] truncate font-mono text-[11px] text-muted" title={l.entityId}>{l.entityId}</p>}
                                        </td>
                                        <td className="px-3 py-3">
                                            <p className="text-ink">{l.actorEmail || "System"}</p>
                                            {l.actorRole && <p className="text-xs text-muted">{l.actorRole}</p>}
                                        </td>
                                        <td className="px-3 py-3"><OutcomeBadge outcome={l.outcome} /></td>
                                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-ink-2">{l.ip || <span className="font-sans text-muted">-</span>}</td>
                                        <td className="px-3 py-3 font-mono text-xs text-ink-2" title={l.hash}>{shortHash(l.hash)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    </>
                )}

                {!loading && total > PAGE_SIZE && (
                    <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
                        <p className="text-xs text-muted">Page {current} of {pages}</p>
                        <div className="flex gap-2">
                            <button type="button" onClick={() => { setPage(current - 1); setOpen(null); }} disabled={current === 1} className={`${ghostBtn} px-3 py-1.5`}>Previous</button>
                            <button type="button" onClick={() => { setPage(current + 1); setOpen(null); }} disabled={current === pages} className={`${ghostBtn} px-3 py-1.5`}>Next</button>
                        </div>
                    </div>
                )}
            </div>

            {opened && <AuditDetailModal log={opened} onClose={() => setOpen(null)} />}
        </div>
    );
}
