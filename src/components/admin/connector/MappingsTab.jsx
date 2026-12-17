import { useCallback, useEffect, useMemo, useState } from "react";
import { createMapping, deactivateMapping, discoverColumns, ERASE_ACTIONS, getMapping, getMappingsByDataSource, labelOf, MASK_STRATEGIES, updateMapping } from "../../../api/connector.js";
import { getDataInventory } from "../../../api/dataInventory.js";
import { canNow } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { dangerBtn, field, ghostBtn, panel, primaryBtn } from "../../shared/ui.js";
import { Empty, ErrorState, errText, lbl, Pill, Shimmer, SourceSelect, td, th } from "./bits.jsx";
import { only } from "../../../utils/validate.js";

const ID_RX = /^[A-Za-z_][A-Za-z0-9_]*$/;

function MappingForm({ dataSourceId, mapping, preset, inventory, onClose, onSaved }) {
    const editing = !!mapping;
    const [initialForm] = useState(() => ({
        schema: "dbo", table: "", column: "", dataType: "", lookupKey: "", inventoryId: "", action: 0, mask: 3, exempt: false, basis: "", active: true,
        ...(preset || {}),
        ...(mapping ? { schema: mapping.schema, table: mapping.table, column: mapping.column, dataType: mapping.dataType, lookupKey: mapping.lookupKey, inventoryId: mapping.inventoryId, action: mapping.action, mask: mapping.mask, exempt: mapping.exempt, basis: mapping.basis, active: mapping.active } : {}),
    }));
    const [form, setForm] = useState(initialForm);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const set = (k) => (e) => {
        const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
        setForm((f) => ({ ...f, [k]: v }));
        setErrors((er) => ({ ...er, [k]: undefined }));
    };
    const needsMask = Number(form.action) === 0;
    const [loading, setLoading] = useState(editing);
    const [loadFailed, setLoadFailed] = useState(false);

    // Edit: load the latest copy of this mapping (GET /api/SchemaFieldMappings/{id}) so the form never shows stale values.
    useEffect(() => {
        if (!editing) return undefined;
        let active = true;
        getMapping(mapping.id).then((res) => {
            if (!active) return;
            if (res.ok) {
                const m = res.data;
                // Only refresh the fields while the form is still untouched: what the user already typed must not be overwritten.
                setForm((f) => (JSON.stringify(f) === JSON.stringify(initialForm) ? { ...f, schema: m.schema, table: m.table, column: m.column, dataType: m.dataType, lookupKey: m.lookupKey, inventoryId: m.inventoryId, action: m.action, mask: m.mask, exempt: m.exempt, basis: m.basis, active: m.active } : f));
            } else { setLoadFailed(true); setError(res.error || "Could not load the latest copy of this mapping."); }
            setLoading(false);
        });
        return () => { active = false; };
    }, [editing, mapping?.id, initialForm]);

    const submit = async (e) => {
        e.preventDefault();
        const found = {};
        for (const [k, label] of [["schema", "Schema"], ["table", "Table"], ["column", "Column"], ["lookupKey", "Lookup key column"]]) {
            const v = form[k].trim();
            if (!v) found[k] = `${label} is required.`;
            else if (!ID_RX.test(v)) found[k] = "Use letters, digits and underscore only; it must not start with a digit.";
        }
        // R3: masking / nullifying the lookup key column itself is a permanent failure at run time. Catch it here.
        if (Number(form.action) !== 1 && form.column.trim() && form.column.trim().toLowerCase() === form.lookupKey.trim().toLowerCase()) found.column = "This is the lookup key column. It cannot be masked or nullified because it finds the person's row. Choose Delete for the action, or pick another column.";
        if (needsMask && Number(form.mask) === 0) found.mask = "Pick how the value is masked. \"None\" is not allowed when the action is Mask.";
        if (form.exempt && !form.basis.trim()) found.basis = "Enter the law or rule that requires keeping this data.";
        if (form.basis.length > 200) found.basis = "Max 200 characters.";
        setErrors(found);
        if (Object.keys(found).length) return;
        setBusy(true);
        setError("");
        const res = editing ? await updateMapping(mapping.id, form) : await createMapping(dataSourceId, form);
        setBusy(false);
        if (!res.ok) return setError(res.error);
        onSaved(editing ? "Mapping updated." : `${form.table.trim()}.${form.column.trim()} mapped.`);
    };

    return (
        <Modal title={editing ? "Edit field mapping" : "Map field"} onClose={() => !busy && onClose()}>
            <form onSubmit={submit} noValidate className={`${panel} max-h-[88vh] space-y-3 overflow-y-auto p-5 sm:p-6`}>
                <div className="pr-8">
                    <h2 className="text-lg font-semibold">{editing ? "Edit field mapping" : "Map field"}</h2>
                    <p className="mt-1 text-sm text-ink-3">Tell the erasure job what to do with this column. The lookup key column is the one that identifies the person's row.</p>
                </div>
                <div className="grid gap-x-4 sm:grid-cols-3">
                    <label className={lbl}>Schema<input value={form.schema} onChange={only("identifier", set("schema"))} disabled={busy} className={field} /><span className={errText}>{errors.schema}</span></label>
                    <label className={lbl}>Table<input value={form.table} onChange={only("identifier", set("table"))} disabled={busy} className={field} /><span className={errText}>{errors.table}</span></label>
                    <label className={lbl}>Column<input value={form.column} onChange={only("identifier", set("column"))} disabled={busy} className={field} /><span className={errText}>{errors.column}</span></label>
                </div>
                <div className="grid gap-x-4 sm:grid-cols-2">
                    <label className={lbl}>Lookup key column
                        <input value={form.lookupKey} onChange={only("identifier", set("lookupKey"))} disabled={busy} placeholder="e.g. StudentId" className={field} />
                        <span className={errText}>{errors.lookupKey}</span>
                    </label>
                    <label className={lbl}>Data type<input value={form.dataType} onChange={set("dataType")} disabled={busy} placeholder="e.g. nvarchar" className={field} /></label>
                </div>
                <label className={lbl}>Data inventory item (optional)
                    <select value={form.inventoryId} onChange={set("inventoryId")} disabled={busy} className={field}>
                        <option value="">Not linked</option>
                        {inventory.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                </label>
                <div className="grid gap-x-4 sm:grid-cols-2">
                    <label className={lbl}>On erasure
                        <select value={form.action} onChange={(e) => { set("action")(e); }} disabled={busy} className={field}>
                            {ERASE_ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                        </select>
                    </label>
                    <label className={lbl}>Mask strategy
                        <select value={form.mask} onChange={set("mask")} disabled={busy} className={field}>
                            {MASK_STRATEGIES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                        </select>
                        <span className={errText}>{errors.mask}</span>
                        {!needsMask && <span className="mt-1 block text-xs text-muted">Only used when the action is Mask (Nullify and Null strategy both write NULL).</span>}
                        {needsMask && Number(form.mask) === 4 && <span className="mt-1 block rounded-lg border border-warn/30 bg-warn-soft px-2.5 py-1.5 text-xs text-warn-ink"><b>Partial, not full erasure.</b> The last 4 characters stay readable. Pick Row-unique token or Type-safe constant if the value must be fully erased.</span>}
                    </label>
                </div>
                <label className="flex items-center gap-2 text-sm text-ink-2">
                    <input type="checkbox" checked={form.exempt} onChange={set("exempt")} disabled={busy} />
                    Exempt from erasure (must be kept by law)
                </label>
                {form.exempt && (
                    <label className={lbl}>Statutory retention basis
                        <input value={form.basis} onChange={set("basis")} disabled={busy} maxLength={200} placeholder="e.g. Income Tax Act, 8 years" className={field} />
                        <span className={errText}>{errors.basis}</span>
                    </label>
                )}
                {editing && (
                    <label className="flex items-center gap-2 text-sm text-ink-2">
                        <input type="checkbox" checked={form.active} onChange={set("active")} disabled={busy} />
                        Active (inactive mappings are ignored by jobs)
                    </label>
                )}
                <Alert>{error}</Alert>
                <div className="flex justify-end gap-2.5 pt-1">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="submit" disabled={busy || loading || loadFailed} className={primaryBtn}>{busy ? "Saving..." : loading ? "Loading..." : editing ? "Save changes" : "Save mapping"}</button>
                </div>
            </form>
        </Modal>
    );
}

export default function MappingsTab({ sources, query }) {
    const manage = canNow(["Mapping.Manage"]); // map / edit / deactivate
    const [sourceId, setSourceId] = useState("");
    const [showInactive, setShowInactive] = useState(false);
    const [maps, setMaps] = useState({ loading: false, rows: [], error: "" });
    const [inventory, setInventory] = useState([]);
    const [disc, setDisc] = useState({ open: false, loading: false, rows: [], error: "", schema: "", table: "" });
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");
    const [confirmRemove, setConfirmRemove] = useState(null);
    const [removing, setRemoving] = useState(false);

    useEffect(() => {
        let active = true;
        getDataInventory().then((res) => { if (active && res.ok) setInventory(res.data.filter((i) => i.id)); });
        return () => { active = false; };
    }, []);

    const loadMaps = useCallback(async (id, inactive) => {
        if (!id) return setMaps({ loading: false, rows: [], error: "" });
        setMaps((m) => ({ ...m, loading: true }));
        const res = await getMappingsByDataSource(id, inactive);
        setMaps(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
    }, []);

    useEffect(() => {
        let active = true;
        if (!sourceId) return undefined;
        getMappingsByDataSource(sourceId, showInactive).then((res) => {
            if (active) setMaps(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
        });
        return () => { active = false; };
    }, [sourceId, showInactive]);

    const pickSource = (id) => { setSourceId(id); setDisc({ open: false, loading: false, rows: [], error: "", schema: "", table: "" }); setFlash(""); if (!id) setMaps({ loading: false, rows: [], error: "" }); else setMaps((m) => ({ ...m, loading: true })); };

    const discover = async () => {
        setDisc((d) => ({ ...d, open: true, loading: true, error: "" }));
        const res = await discoverColumns(sourceId, { schema: disc.schema, table: disc.table });
        setDisc((d) => ({ ...d, loading: false, rows: res.ok ? res.data : [], error: res.ok ? "" : res.error }));
    };

    const done = (msg) => { setModal(null); setFlash(msg); loadMaps(sourceId, showInactive); if (disc.open && !disc.loading) discover(); };

    const remove = async (m) => {
        setFlash("");
        setRemoving(true);
        const res = await deactivateMapping(m.id);
        setRemoving(false);
        setConfirmRemove(null);
        if (!res.ok) return setMaps((s) => ({ ...s, error: res.error }));
        setFlash(`${m.table}.${m.column} mapping deactivated. Send a new version for approval so jobs stop using it.`);
        loadMaps(sourceId, showInactive);
    };

    // Same table already mapped: reuse its lookup key so the admin does not retype it for every column.
    const lookupFor = (c) => maps.rows.find((m) => m.schema === c.schema && m.table === c.table && m.lookupKey)?.lookupKey || "";

    const rows = useMemo(() => {
        const q = (query || "").trim().toLowerCase();
        return maps.rows.filter((m) => !q || [m.schema, m.table, m.column, m.lookupKey].some((v) => v.toLowerCase().includes(q)));
    }, [maps.rows, query]);
    const invName = (id) => inventory.find((i) => i.id === id)?.name || "";

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <label className={`${lbl} w-full max-w-sm`}>Data source
                    <SourceSelect value={sourceId} onChange={pickSource} sources={sources.rows} />
                </label>
                {sourceId && (
                    <div className="flex flex-wrap items-center gap-3">
                        <label className="flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />Show inactive</label>
                        <button type="button" onClick={() => loadMaps(sourceId, showInactive)} disabled={maps.loading} className={ghostBtn}><Icon name="refresh" className={`h-4 w-4 ${maps.loading ? "animate-spin" : ""}`} />Refresh</button>
                        {manage && <button type="button" onClick={() => setModal({ kind: "form", item: null, preset: null })} className={ghostBtn}>+ Map manually</button>}
                        {manage && <button type="button" onClick={discover} className={primaryBtn}><Icon name="search" className="h-4 w-4" />Discover columns</button>}
                    </div>
                )}
            </div>
            <ErrorState error={sources.error} />
            {flash && <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}
            {!sourceId ? (
                <div className={panel}><Empty title="Pick a data source">Choose a data source to see its mapped columns and to discover new ones.</Empty></div>
            ) : (
                <>
                    <ErrorState error={maps.error} onRetry={() => loadMaps(sourceId, showInactive)} />
                    <Alert tone="info">Changes here are saved as live mappings only. Erasure and export jobs run on the last <b>approved</b> version, so send your changes for approval in the <b>Mapping approval</b> tab.</Alert>
                    {rows.some((m) => m.active && !m.exempt && m.action === 0 && m.mask === 4) && <Alert tone="warning">{rows.filter((m) => m.active && !m.exempt && m.action === 0 && m.mask === 4).length} mapped column(s) use Partial mask. Erasure keeps their last 4 characters, so this is <b>partial, not full erasure</b>.</Alert>}
                    <div className={`${panel} overflow-hidden`}>
                        <div className="border-b border-line px-5 py-3.5 text-sm font-semibold text-ink">Mapped columns</div>
                        {maps.loading ? <Shimmer rows={3} /> : rows.length === 0 ? (
                            <Empty title={maps.rows.length ? "No mappings match this search" : "No columns mapped yet"}>{maps.rows.length ? "Try another search." : "Use Discover columns, then Map on each column that holds personal data."}</Empty>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[900px]">
                                    <thead className="bg-soft"><tr><th className={`${th} pl-5`}>Column</th><th className={th}>Lookup key</th><th className={th}>On erasure</th><th className={th}>Inventory</th><th className={th}>Status</th><th className={`${th} pr-5`} /></tr></thead>
                                    <tbody className="divide-y divide-line">
                                        {rows.map((m) => (
                                            <tr key={m.id} className={`align-top hover:bg-soft ${m.active ? "" : "opacity-60"}`}>
                                                <td className={`${td} pl-5`}><p className="font-mono text-[13px] font-semibold text-ink">{m.schema}.{m.table}.{m.column}</p><p className="text-xs text-muted">{m.dataType || "-"}</p></td>
                                                <td className={`${td} font-mono text-[13px]`}>{m.lookupKey}</td>
                                                <td className={td}>
                                                    {m.exempt ? <Pill tone="info">Exempt</Pill> : <Pill tone={m.action === 1 ? "bad" : "muted"}>{labelOf(ERASE_ACTIONS, m.action)}</Pill>}
                                                    {!m.exempt && m.action === 0 && <span className="mt-1 block text-xs text-muted">{labelOf(MASK_STRATEGIES, m.mask)}</span>}
                                                    {!m.exempt && m.action === 0 && m.mask === 4 && <span className="mt-1 block"><Pill tone="warn" title="The last 4 characters are kept">Partial, not full erasure</Pill></span>}
                                                    {m.exempt && m.basis && <span className="mt-1 block max-w-[220px] text-xs text-muted">{m.basis}</span>}
                                                </td>
                                                <td className={td}>{invName(m.inventoryId) || "-"}</td>
                                                <td className={td}><Pill tone={m.active ? "ok" : "muted"}>{m.active ? "Active" : "Inactive"}</Pill></td>
                                                <td className={`${td} whitespace-nowrap pr-5 text-right`}>
                                                    {manage && <button type="button" onClick={() => setModal({ kind: "form", item: m })} className="font-semibold text-brand-ink hover:underline">Edit</button>}
                                                    {manage && m.active && <button type="button" onClick={() => setConfirmRemove(m)} className="ml-4 font-semibold text-bad-ink hover:underline">Deactivate</button>}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                    {disc.open && (
                        <div className={`${panel} overflow-hidden`}>
                            <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-3.5">
                                <span className="mr-auto text-sm font-semibold text-ink">Columns found in the database</span>
                                <input value={disc.schema} onChange={(e) => setDisc((d) => ({ ...d, schema: e.target.value }))} placeholder="Schema filter" className={`${field} !mt-0 w-36`} />
                                <input value={disc.table} onChange={(e) => setDisc((d) => ({ ...d, table: e.target.value }))} placeholder="Table filter" className={`${field} !mt-0 w-36`} />
                                <button type="button" onClick={discover} disabled={disc.loading} className={ghostBtn}>{disc.loading ? "Reading..." : "Apply"}</button>
                            </div>
                            {disc.error && <div className="p-4"><ErrorState error={disc.error} /></div>}
                            {disc.loading ? <Shimmer rows={4} /> : !disc.error && disc.rows.length === 0 ? <Empty title="No columns found">Check the filters, or test the connection on the Data sources tab.</Empty> : (
                                <div className="max-h-[420px] overflow-auto">
                                    <table className="w-full min-w-[640px]">
                                        <thead className="sticky top-0 bg-soft"><tr><th className={`${th} pl-5`}>Table</th><th className={th}>Column</th><th className={th}>Type</th><th className={th}>Null</th><th className={`${th} pr-5`} /></tr></thead>
                                        <tbody className="divide-y divide-line">
                                            {disc.rows.map((c) => (
                                                <tr key={`${c.schema}.${c.table}.${c.column}`} className="hover:bg-soft">
                                                    <td className={`${td} pl-5 font-mono text-[13px]`}>{c.schema}.{c.table}</td>
                                                    <td className={`${td} font-mono text-[13px] font-semibold text-ink`}>{c.column}</td>
                                                    <td className={td}>{c.sqlType}</td>
                                                    <td className={td}>{c.nullable ? "Yes" : "No"}</td>
                                                    <td className={`${td} pr-5 text-right`}>
                                                        {c.mapped ? <Pill tone="ok">Mapped</Pill> : !(ID_RX.test(c.schema) && ID_RX.test(c.table) && ID_RX.test(c.column)) ? (
                                                            <Pill tone="warn" title="Kavach can only map names with letters, digits and underscore, not starting with a digit. Rename the column in the database or ask the DBA for a view with a plain name.">Name not supported</Pill>
                                                        ) : manage ? (
                                                            <button type="button" onClick={() => setModal({ kind: "form", item: null, preset: { schema: c.schema, table: c.table, column: c.column, dataType: c.sqlType, lookupKey: lookupFor(c) } })} className="font-semibold text-brand-ink hover:underline">Map</button>
                                                        ) : null}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}
            {confirmRemove && (
                <Modal title="Deactivate mapping" onClose={() => !removing && setConfirmRemove(null)}>
                    <div className={`${panel} mx-auto max-w-md space-y-4 p-5 sm:p-6`}>
                        <h2 className="pr-8 text-lg font-semibold">Deactivate {confirmRemove.table}.{confirmRemove.column}?</h2>
                        <p className="text-sm text-ink-3">The column is no longer part of the live mappings. Jobs keep using the last approved version until you send and get a new version approved.</p>
                        <div className="flex justify-end gap-2.5">
                            <button type="button" onClick={() => setConfirmRemove(null)} disabled={removing} className={ghostBtn}>Cancel</button>
                            <button type="button" onClick={() => remove(confirmRemove)} disabled={removing} className={dangerBtn}>{removing ? "Deactivating..." : "Deactivate"}</button>
                        </div>
                    </div>
                </Modal>
            )}
            {modal?.kind === "form" && <MappingForm dataSourceId={sourceId} mapping={modal.item} preset={modal.preset} inventory={inventory} onClose={() => setModal(null)} onSaved={done} />}
        </>
    );
}
