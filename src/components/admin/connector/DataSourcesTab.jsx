import { useMemo, useRef, useState } from "react";
import { createDataSource, DB_TYPES, deleteDataSource, getDataSource, healthLabel, HEALTH_TONE, labelOf, testDataSource, updateDataSource } from "../../../api/connector.js";
import { getOrgHierarchy } from "../../../api/orgUnit.js";
import { flatten } from "../../../utils/orgUnit.js";
import { formatDate } from "../../../utils/breach.js";
import { canNow } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn, dangerBtn } from "../../shared/ui.js";
import { Empty, ErrorState, errText, lbl, Pill, Shimmer, td, th } from "./bits.jsx";
import { useEffect } from "react";

const EMPTY = { name: "", dbType: 1, mode: "DirectTls", orgUnitId: "", discovery: "", execution: "" };

function SourceForm({ source, onClose, onSaved }) {
    const editing = !!source;
    const [form, setForm] = useState(editing ? { ...EMPTY, name: source.name, dbType: source.dbType, mode: source.mode, orgUnitId: source.orgUnitId } : EMPTY);
    const [units, setUnits] = useState([]);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const internal = Number(form.dbType) === 0;
    const [loading, setLoading] = useState(editing);
    const [loadFailed, setLoadFailed] = useState(false);
    const touched = useRef(false); // user already typed: the fresh copy must not overwrite it

    // Edit: load the latest copy of this source (GET /api/DataSources/{id}) so the form never shows stale values.
    useEffect(() => {
        if (!editing) return undefined;
        let active = true;
        getDataSource(source.id).then((res) => {
            if (!active) return;
            if (res.ok) { if (!touched.current) setForm((f) => ({ ...f, name: res.data.name, dbType: res.data.dbType, mode: res.data.mode, orgUnitId: res.data.orgUnitId })); }
            else { setLoadFailed(true); setError(res.error || "Could not load the latest copy of this data source."); }
            setLoading(false);
        });
        return () => { active = false; };
    }, [editing, source?.id]);

    useEffect(() => {
        let active = true;
        getOrgHierarchy().then((res) => { if (active && res.ok) setUnits(flatten(res.data)); });
        return () => { active = false; };
    }, []);

    const set = (k) => (e) => { touched.current = true; setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((er) => ({ ...er, [k]: undefined })); };

    const submit = async (e) => {
        e.preventDefault();
        const found = {};
        if (!form.name.trim()) found.name = "Source name is required.";
        else if (form.name.trim().length > 120) found.name = "Max 120 characters.";
        // A new external source needs at least one connection string; on edit, blank keeps the stored one.
        if (!editing && !internal && !form.discovery.trim() && !form.execution.trim()) found.discovery = "Enter at least a discovery connection string.";
        for (const key of ["discovery", "execution"]) {
            const cs = form[key].trim();
            if (!cs || found[key]) continue;
            if (/integrated\s*security\s*=\s*(true|sspi|yes)/i.test(cs)) found[key] = "Integrated Security is not allowed. Use a SQL login.";
            else if (!/encrypt\s*=\s*(true|yes|mandatory|strict)/i.test(cs)) found[key] = "The connection string must include Encrypt=True.";
            else if (!/(initial\s*catalog|database)\s*=/i.test(cs) || !/(data\s*source|server)\s*=/i.test(cs)) found[key] = "Server and Initial Catalog are required.";
        }
        setErrors(found);
        if (Object.keys(found).length) return;
        setBusy(true);
        setError("");
        const res = editing ? await updateDataSource(source.id, form) : await createDataSource(form);
        setBusy(false);
        if (!res.ok) return setError(res.error);
        onSaved(editing ? `"${form.name.trim()}" updated.` : `Data source "${form.name.trim()}" added. Run "Test connection" to check it.`);
    };

    return (
        <Modal title={editing ? "Edit data source" : "Add data source"} onClose={() => !busy && onClose()}>
            <form onSubmit={submit} noValidate className={`${panel} max-h-[88vh] space-y-3 overflow-y-auto p-5 sm:p-6`}>
                <div className="pr-8">
                    <h2 className="text-lg font-semibold">{editing ? "Edit data source" : "Add data source"}</h2>
                    <p className="mt-1 text-sm text-ink-3">A database that holds personal data. Erasure and DSAR jobs read and change it.</p>
                </div>
                <label className={lbl}>Source name
                    <input value={form.name} onChange={set("name")} disabled={busy} maxLength={120} placeholder="e.g. Billing database" className={field} />
                    <span className={errText}>{errors.name}</span>
                </label>
                <div className="grid gap-x-4 sm:grid-cols-2">
                    <label className={lbl}>Database type
                        <select value={form.dbType} onChange={set("dbType")} disabled={busy || editing} className={field}>
                            {DB_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </select>
                        {editing && <span className="mt-1 block text-xs text-muted">The type cannot be changed after creation.</span>}
                    </label>
                    <label className={lbl}>Connection mode
                        <input value={form.mode} onChange={set("mode")} disabled={busy} maxLength={40} placeholder="DirectTls" className={field} />
                    </label>
                </div>
                <label className={lbl}>Organisation unit (optional)
                    <select value={form.orgUnitId} onChange={set("orgUnitId")} disabled={busy} className={field}>
                        <option value="">Whole organisation</option>
                        {units.map((u) => <option key={u.id} value={u.id}>{`${"— ".repeat(u.depth - 1)}${u.name}`}</option>)}
                    </select>
                </label>
                {!internal && (
                    <>
                        <label className={lbl}>Discovery connection string {editing && <span className="font-normal text-muted">(leave blank to keep the saved one)</span>}
                            <textarea value={form.discovery} onChange={set("discovery")} disabled={busy} rows={2} autoComplete="off" spellCheck={false} placeholder="Read-only login, used to list tables and columns" className={`${field} font-mono text-xs`} />
                            <span className={errText}>{errors.discovery}</span>
                        </label>
                        <label className={lbl}>Execution connection string {editing && <span className="font-normal text-muted">(leave blank to keep the saved one)</span>}
                            <textarea value={form.execution} onChange={set("execution")} disabled={busy} rows={2} autoComplete="off" spellCheck={false} placeholder="Login that is allowed to mask, nullify or delete rows" className={`${field} font-mono text-xs`} />
                            <span className={errText}>{errors.execution}</span>
                        </label>
                        <Alert tone="info">The server rejects connection strings without Encrypt=True, with Integrated Security, or that point to localhost or private IP addresses. Connection strings are encrypted on the server and are never shown again, so the saved values cannot be displayed.</Alert>
                    </>
                )}
                <Alert>{error}</Alert>
                <div className="flex justify-end gap-2.5 pt-1">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="submit" disabled={busy || loading || loadFailed} className={primaryBtn}>{busy ? "Saving..." : loading ? "Loading..." : editing ? "Save changes" : "Add data source"}</button>
                </div>
            </form>
        </Modal>
    );
}

function ConfirmDelete({ source, onClose, onDeleted }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const go = async () => {
        setBusy(true);
        const res = await deleteDataSource(source.id);
        setBusy(false);
        if (!res.ok) return setError(res.error);
        onDeleted(`"${source.name}" deleted.`);
    };
    return (
        <Modal title="Delete data source" onClose={() => !busy && onClose()}>
            <div className={`${panel} mx-auto max-w-md space-y-4 p-5 sm:p-6`}>
                <h2 className="pr-8 text-lg font-semibold">Delete "{source.name}"?</h2>
                <p className="text-sm text-ink-3">Its field mappings and principal links stop working, and future erasure jobs will skip this source. Data inside the database itself is not touched.</p>
                <Alert>{error}</Alert>
                <div className="flex justify-end gap-2.5">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="button" onClick={go} disabled={busy} className={dangerBtn}>{busy ? "Deleting..." : "Delete"}</button>
                </div>
            </div>
        </Modal>
    );
}

export default function DataSourcesTab({ sources, query, onChanged }) {
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");
    const [testing, setTesting] = useState("");
    const [results, setResults] = useState({});
    const manage = canNow(["DataSource.Manage"]); // add / edit / delete / test connection

    const rows = useMemo(() => {
        const q = (query || "").trim().toLowerCase();
        return sources.rows.filter((s) => !q || [s.name, s.mode, s.health, labelOf(DB_TYPES, s.dbType)].some((v) => String(v).toLowerCase().includes(q)));
    }, [sources.rows, query]);

    const done = (msg) => { setModal(null); setFlash(msg); onChanged(); };

    const test = async (s) => {
        setTesting(s.id);
        setFlash("");
        const res = await testDataSource(s.id);
        setTesting("");
        setResults((r) => ({ ...r, [s.id]: res.ok ? { ok: res.data.healthy, text: res.data.message || res.data.status } : { ok: false, text: res.error } }));
        if (res.ok) onChanged();
    };

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="max-w-3xl text-sm text-ink-3">External and internal databases that hold personal data. Test a connection after adding or editing it; health shows Pending check until the first test.</p>
                <div className="flex gap-2">
                    <button type="button" onClick={onChanged} disabled={sources.loading} className={ghostBtn}><Icon name="refresh" className={`h-4 w-4 ${sources.loading ? "animate-spin" : ""}`} />Refresh</button>
                    {manage && <button type="button" onClick={() => { setFlash(""); setModal({ kind: "form", item: null }); }} className={primaryBtn}>+ Add data source</button>}
                </div>
            </div>
            {flash && <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}
            <ErrorState error={sources.error} onRetry={onChanged} />
            <div className={`${panel} overflow-hidden`}>
                {sources.loading ? <Shimmer rows={3} /> : rows.length === 0 ? (
                    <Empty title={sources.rows.length ? "No data sources match this search" : sources.error ? "Data sources could not be loaded" : "No data sources yet"}>
                        {sources.rows.length || sources.error ? "Try another search." : 'Use "Add data source" to connect the first database.'}
                    </Empty>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[860px]">
                            <thead className="bg-soft"><tr><th className={`${th} pl-5`}>Source</th><th className={th}>Type</th><th className={th}>Mode</th><th className={th}>Connections</th><th className={th}>Health</th><th className={`${th} pr-5`} /></tr></thead>
                            <tbody className="divide-y divide-line">
                                {rows.map((s) => {
                                    const r = results[s.id];
                                    return (
                                        <tr key={s.id} className="align-top hover:bg-soft">
                                            <td className={`${td} pl-5`}><p className="font-medium text-ink">{s.name}</p><p className="text-xs text-muted">Added {formatDate(s.createdAt)}</p></td>
                                            <td className={td}>{labelOf(DB_TYPES, s.dbType)}</td>
                                            <td className={td}>{s.mode}</td>
                                            <td className={td}>
                                                <div className="flex flex-wrap gap-1.5">
                                                    <Pill tone={s.hasDiscovery ? "ok" : "muted"}>Discovery {s.hasDiscovery ? "set" : "not set"}</Pill>
                                                    <Pill tone={s.hasExecution ? "ok" : "muted"}>Execution {s.hasExecution ? "set" : "not set"}</Pill>
                                                </div>
                                            </td>
                                            <td className={td}>
                                                <Pill tone={HEALTH_TONE[String(s.health).toLowerCase()] || "muted"}>{healthLabel(s.health)}</Pill>
                                                <span className="mt-1 block text-xs text-muted">{s.checkedAt ? `Checked ${formatDate(s.checkedAt)}` : "Never checked"}</span>
                                                {r && <span className={`mt-1 block max-w-[240px] break-words text-xs ${r.ok ? "text-ok-ink" : "text-bad-ink"}`}>{r.text}</span>}
                                            </td>
                                            <td className={`${td} whitespace-nowrap pr-5 text-right`}>
                                                {manage && <button type="button" onClick={() => test(s)} disabled={testing === s.id} className="font-semibold text-brand-ink hover:underline disabled:opacity-50">{testing === s.id ? "Testing..." : "Test connection"}</button>}
                                                {manage && <button type="button" onClick={() => { setFlash(""); setModal({ kind: "form", item: s }); }} className="ml-4 font-semibold text-brand-ink hover:underline">Edit</button>}
                                                {manage && <button type="button" onClick={() => { setFlash(""); setModal({ kind: "delete", item: s }); }} className="ml-4 font-semibold text-bad-ink hover:underline">Delete</button>}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
            {modal?.kind === "form" && <SourceForm source={modal.item} onClose={() => setModal(null)} onSaved={done} />}
            {modal?.kind === "delete" && <ConfirmDelete source={modal.item} onClose={() => setModal(null)} onDeleted={done} />}
        </>
    );
}
