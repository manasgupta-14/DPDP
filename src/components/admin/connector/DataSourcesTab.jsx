import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import HowToSend from "../ingestion/HowToSend.jsx";
import ApiBridgeSecretModal from "./ApiBridgeSecret.jsx";
import { CONNECTION_MODES, createDataSource, DB_TYPES, defaultPortOf, deleteDataSource, explainConnectError, getDataSource, ENDPOINT_MAX, endpointProblem, healthLabel, HEALTH_TONE, isApiBridge, labelOf, modeLabel, testDataSource, updateDataSource } from "../../../api/connector.js";
import { getOrgHierarchy } from "../../../api/orgUnit.js";
import { flatten } from "../../../utils/orgUnit.js";
import { formatDate } from "../../../utils/breach.js";
import { canNow } from "../../../auth/access.js";
import { getSession } from "../../../auth/authStore.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn, dangerBtn } from "../../shared/ui.js";
import { Empty, ErrorState, errText, lbl, Pill, Shimmer, td, th } from "./bits.jsx";
import { only } from "../../../utils/validate.js";

const HOST_BAD = /[\s'"`;]/;

const EMPTY = {
    name: "", dbType: 1, mode: "DirectTls", orgUnitId: "",
    host: "", port: String(defaultPortOf(1)), databaseName: "", trust: false,
    discUser: "", discPass: "",
    execUser: "", execPass: "", writeOpen: false, removeExecution: false,
    endpoint: "",
};

function formFrom(src) {
    const type = Number(src.dbType);
    return {
        name: src.name, dbType: type, mode: src.mode || "DirectTls", orgUnitId: src.orgUnitId,
        host: src.host || "", port: String(src.port ?? defaultPortOf(type) ?? ""), databaseName: src.databaseName || "", trust: !!src.trustCert,
        discUser: src.discoveryUser || "", discPass: "",
        execUser: src.executionUser || "", execPass: "", writeOpen: !!src.hasExecution, removeExecution: false,
        endpoint: src.apiBridgeEndpointUrl || "",
    };
}

function validate(form, saved) {
    const editing = !!saved;
    const e = {};
    const name = form.name.trim();
    if (!name) e.name = "Source name is required.";
    else if (name.length > 120) e.name = "Max 120 characters.";
    if (isApiBridge(form.mode)) {
        const problem = endpointProblem(form.endpoint);
        if (problem) e.endpoint = problem;
        return e;
    }
    if (Number(form.dbType) === 0) return e;

    const host = form.host.trim();
    if (!host) e.host = "Host is required.";
    else if (HOST_BAD.test(host)) e.host = "Host cannot contain spaces, quotes or semicolons.";
    else if (host.length > 255) e.host = "Max 255 characters.";

    const portText = String(form.port).trim();
    if (!portText) e.port = "Port is required.";
    else if (!/^\d+$/.test(portText) || Number(portText) < 1 || Number(portText) > 65535) e.port = "Port must be a number from 1 to 65535.";

    const database = form.databaseName.trim();
    if (!database) e.databaseName = "Database name is required.";
    else if (database.length > 128) e.databaseName = "Max 128 characters.";

    const du = form.discUser.trim();
    if (!du) e.discUser = "The read-only login username is required.";
    else if (du.length > 128) e.discUser = "Max 128 characters.";
    const discNeedsPassword = !editing || !saved.discoveryUser || du !== saved.discoveryUser;
    if (du && discNeedsPassword && !form.discPass) e.discPass = editing && saved.discoveryUser ? "A changed username needs its password again." : "Password is required.";
    else if (form.discPass.length > 256) e.discPass = "Max 256 characters.";

    if (form.writeOpen && !form.removeExecution) {
        const eu = form.execUser.trim();
        if (!eu) e.execUser = "Enter the write login username, or remove the write login.";
        else if (eu.length > 128) e.execUser = "Max 128 characters.";
        else if (du && eu.toLowerCase() === du.toLowerCase()) e.execUser = "The write login must be a different user from the read-only login.";
        const execNeedsPassword = !editing || !saved.hasExecution || !saved.executionUser || eu !== saved.executionUser;
        if (eu && execNeedsPassword && !form.execPass) e.execPass = editing && saved.executionUser && saved.hasExecution ? "A changed username needs its password again." : "Password is required.";
        else if (form.execPass.length > 256) e.execPass = "Max 256 characters.";
    }
    return e;
}

const toResult = (res) => (res.ok
    ? { ok: res.data.healthy, status: res.data.status, text: res.data.message || res.data.status, warning: res.data.warning, executionHealthy: res.data.executionHealthy, discoveryCanWrite: res.data.discoveryCanWrite }
    : { ok: false, text: explainConnectError(res.error), warning: "", executionHealthy: null });

function WriteBadge({ source, result }) {
    const title = source.executionUser ? `Username: ${source.executionUser}` : undefined;
    if (result?.executionHealthy === true) return <Pill tone="ok" title={title}>Write OK</Pill>;
    if (result?.executionHealthy === false) return <Pill tone="bad" title={title}>Write failed</Pill>;
    if (result?.ok) return <Pill tone="muted">Write not set</Pill>;
    return <Pill tone={source.hasExecution ? "ok" : "muted"} title={title}>Write {source.hasExecution ? "set" : "not set"}</Pill>;
}

const checkbox = "h-4 w-4 shrink-0 rounded border-line-strong text-brand focus:ring-focus";
const card = "rounded-[14px] border border-line bg-surface p-4 sm:p-5";
const cardTitle = "flex flex-wrap items-center gap-2.5 text-base font-semibold text-ink";

function LoginFields({ idPrefix, userLabel, passLabel, user, pass, onUser, onPass, userError, passError, disabled, keepHint, userPlaceholder }) {
    return (
        <div className="mt-3 grid gap-x-4 sm:grid-cols-2">
            <label className={lbl}>{userLabel}
                <input id={`${idPrefix}-user`} value={user} onChange={onUser} disabled={disabled} maxLength={128} autoComplete="off" spellCheck={false} placeholder={userPlaceholder} className={field} />
                <span className={errText}>{userError}</span>
            </label>
            <label className={lbl}>{passLabel} {keepHint && <span className="font-normal text-muted">(blank keeps saved)</span>}
                <input id={`${idPrefix}-pass`} type="password" value={pass} onChange={onPass} disabled={disabled} maxLength={256} autoComplete="new-password" spellCheck={false} placeholder={keepHint ? "Khaali chhodein to purana password rahega" : ""} className={field} />
                <span className={errText}>{passError}</span>
            </label>
        </div>
    );
}

function SourceForm({ source, onClose, onSaved }) {
    const editing = !!source;
    const [initialForm] = useState(() => (editing ? formFrom(source) : EMPTY));
    const [form, setForm] = useState(initialForm);
    const [saved, setSaved] = useState(source || null);
    const [units, setUnits] = useState([]);
    const [errors, setErrors] = useState({});
    const [action, setAction] = useState("");
    const busy = action !== "";
    const [error, setError] = useState("");
    const internal = Number(form.dbType) === 0;
    const bridge = isApiBridge(form.mode);
    const noConn = internal || bridge;
    const [secretOpen, setSecretOpen] = useState(false);
    const [loading, setLoading] = useState(editing);
    const [loadFailed, setLoadFailed] = useState(false);

    useEffect(() => {
        if (!editing) return undefined;
        let active = true;
        getDataSource(source.id).then((res) => {
            if (!active) return;
            if (res.ok) {
                setSaved(res.data);
                setForm((f) => (JSON.stringify(f) === JSON.stringify(initialForm) ? formFrom(res.data) : f));
            } else { setLoadFailed(true); setError(res.error || "Could not load the latest copy of this data source."); }
            setLoading(false);
        });
        return () => { active = false; };
    }, [editing, source?.id, initialForm]);

    useEffect(() => {
        let active = true;
        getOrgHierarchy().then((res) => { if (active && res.ok) setUnits(flatten(res.data)); });
        return () => { active = false; };
    }, []);

    const patch = (changes) => { setForm((f) => ({ ...f, ...changes })); setErrors((er) => ({ ...er, ...Object.fromEntries(Object.keys(changes).map((k) => [k, undefined])) })); };
    const set = (k) => (e) => patch({ [k]: e.target.value });
    const setPort = (e) => patch({ port: e.target.value.replace(/\D/g, "").slice(0, 5) });
    const setType = (e) => {
        const t = Number(e.target.value);
        setForm((f) => {
            const portIsDefault = f.port === "" || f.port === String(defaultPortOf(f.dbType) ?? "");
            return { ...f, dbType: t, port: portIsDefault ? String(defaultPortOf(t) ?? "") : f.port };
        });
        setErrors((er) => ({ ...er, port: undefined }));
    };

    const run = async (andTest) => {
        const found = validate(form, saved);
        setErrors(found);
        if (Object.keys(found).length) return;
        setAction(andTest ? "test" : "save");
        setError("");
        const res = editing ? await updateDataSource(source.id, form) : await createDataSource(form);
        if (!res.ok) { setAction(""); return setError(explainConnectError(res.error)); }
        const name = form.name.trim();
        if (internal) {
            setAction("");
            return onSaved(`"${name}" ${editing ? "updated" : "saved"}.`);
        }
        if (bridge) {
            const id = res.data?.id || source?.id;
            const st = await testDataSource(id);
            setAction("");
            const warn = st.ok && st.data.warning ? ` ${st.data.warning}` : "";
            return onSaved(`"${name}" ${editing ? "updated" : "saved"}. Status: ${st.ok ? healthLabel(st.data.status) : "not checked"}.${warn}`, { id, result: toResult(st) });
        }
        if (!andTest) setAction("test");
        const id = res.data?.id || source?.id;
        const test = toResult(await testDataSource(id));
        setAction("");
        onSaved(`"${name}" ${editing ? "updated" : "saved"}. ${test.text}`, { id, result: test });
    };
    const submit = (e) => { e.preventDefault(); run(true); };

    const legacy = editing && !noConn && saved && !saved.host;
    const keepDisc = editing && !!saved?.discoveryUser && form.discUser.trim() === saved.discoveryUser;
    const keepExec = editing && !!saved?.hasExecution && !!saved?.executionUser && form.execUser.trim() === saved.executionUser;
    const execOff = busy || form.removeExecution;

    const orgName = getSession()?.organizationName;
    const blocked = busy || loading || loadFailed;

    const engineName = labelOf(DB_TYPES, form.dbType);
    const modeName = labelOf(CONNECTION_MODES, form.mode);
    const subtitle = editing ? [saved?.name || source.name, engineName, modeName].filter(Boolean).join(" · ") : `Data connectors${orgName ? ` / ${orgName}` : ""}`;
    const readSet = editing && !!saved?.discoveryUser;
    const writeSet = editing && !!saved?.hasExecution && !form.removeExecution;
    const setExecUser = (e) => patch({ execUser: e.target.value, writeOpen: e.target.value.trim() !== "" });

    return (
        <>
        <Modal title={editing ? "Edit data source" : "Add data source"} onClose={() => !busy && onClose()}>
            <form onSubmit={submit} noValidate className={`${panel} max-h-[90vh] overflow-y-auto p-5 sm:p-7`}>
                <div className="pr-10">
                    <h2 className="text-xl font-semibold tracking-tight text-ink">{editing ? "Edit data source" : "Add data source"}</h2>
                    <p className="mt-0.5 text-sm text-muted">{subtitle}</p>
                </div>

                <div className="mt-5 space-y-4">
                    <section className={card} aria-labelledby="ds-src">
                        <h3 id="ds-src" className={cardTitle}><Icon name="layout" className="h-[18px] w-[18px]" />Source</h3>
                        <label className={`${lbl} mt-3`}>Source name
                            <input value={form.name} onChange={only("title", set("name"))} disabled={busy} maxLength={120} placeholder="e.g. Hostel database" className={field} />
                            <span className={errText}>{errors.name}</span>
                        </label>
                        <div className="mt-3 grid gap-x-4 sm:grid-cols-3">
                            <label className={lbl}>Org unit
                                <select value={form.orgUnitId} onChange={set("orgUnitId")} disabled={busy} className={field}>
                                    <option value="">Whole organisation</option>
                                    {units.map((u) => <option key={u.id} value={u.id}>{`${"— ".repeat(u.depth - 1)}${u.name}`}</option>)}
                                </select>
                            </label>
                            <label className={lbl}>Connector mode
                                <select value={form.mode} onChange={set("mode")} disabled={busy || internal || editing} className={field}>
                                    {CONNECTION_MODES.map((m) => <option key={m.value} value={m.value} disabled={!m.enabled}>{m.enabled ? m.label : `${m.label} (coming soon)`}</option>)}
                                </select>
                            </label>
                            <label className={lbl}>Database engine
                                <select value={form.dbType} onChange={setType} disabled={busy || editing} className={field}>
                                    {DB_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                                </select>
                                {editing && <span className="mt-1 block text-xs text-muted">Cannot be changed after creation.</span>}
                            </label>
                        </div>
                        {editing && <p className="mt-2 text-xs text-muted">Connector mode cannot be changed after creation.</p>}
                    </section>

                    {bridge ? (
                        <section className={card} aria-labelledby="ds-bridge">
                            <h3 id="ds-bridge" className={cardTitle}>
                                <Icon name="database" className="h-[18px] w-[18px]" />API Bridge
                                {editing && <Pill tone={saved?.hasApiBridgeSecret ? "ok" : "warn"}>{saved?.hasApiBridgeSecret ? "Secret set" : "Secret missing"}</Pill>}
                            </h3>
                            <p className="mt-1 text-sm text-muted">The other system sends data with a webhook key (Data ingestion &gt; Systems that push people). No host, port, database or login is needed. The engine is for information only.</p>
                            <label className={`${lbl} mt-3`}>Endpoint address
                                <input value={form.endpoint} onChange={set("endpoint")} disabled={busy} maxLength={ENDPOINT_MAX} autoComplete="off" spellCheck={false} inputMode="url" placeholder="https://erp.college.edu/kavach" className={field} />
                                <span className={errText}>{errors.endpoint}</span>
                            </label>
                            {editing ? (
                                <div className="mt-3 flex flex-wrap items-center gap-3">
                                    <button type="button" onClick={() => setSecretOpen(true)} disabled={busy || loading || loadFailed} className={ghostBtn}>{saved?.hasApiBridgeSecret ? "Signing secret badlo (rotate)" : "Signing secret banao"}</button>
                                    <span className="text-xs text-muted">The secret is shown only once.</span>
                                </div>
                            ) : (
                                <p className="mt-3 text-xs text-muted">Save the source first, then open Edit to create its signing secret.</p>
                            )}
                            {editing && !loading && !saved?.hasApiBridgeSecret && <p className="mt-2 text-xs font-medium text-warn-ink">Erasure and DSAR requests cannot be sent to the other system until a signing secret exists.</p>}
                            {editing && (
                                <details className="mt-4 rounded-[12px] border border-line bg-soft px-4 py-3">
                                    <summary className="cursor-pointer text-sm font-semibold text-ink">Integration guide for developers</summary>
                                    <div className="mt-3"><HowToSend /></div>
                                </details>
                            )}
                        </section>
                    ) : internal ? (
                        <p className="rounded-[12px] border border-line bg-soft px-4 py-3 text-sm text-ink-3">Internal uses Kavach&apos;s own database. No host, port, database or login is needed.</p>
                    ) : (
                        <>
                            {legacy && <Alert tone="warning">This source was saved before host details were stored. Enter the host, port, database and the logins once; after that it is saved in the new format.</Alert>}

                            <section className={card} aria-labelledby="ds-conn">
                                <h3 id="ds-conn" className={cardTitle}><Icon name="database" className="h-[18px] w-[18px]" />Connection</h3>
                                <div className="mt-3 grid gap-x-4 sm:grid-cols-[1fr_9rem]">
                                    <label className={lbl}>Host
                                        <input value={form.host} onChange={only("host", set("host"))} disabled={busy} maxLength={255} autoComplete="off" spellCheck={false} placeholder="e.g. hosteldb.university.edu" className={field} />
                                        <span className={errText}>{errors.host}</span>
                                    </label>
                                    <label className={lbl}>Port
                                        <input value={form.port} onChange={setPort} disabled={busy} inputMode="numeric" autoComplete="off" placeholder={String(defaultPortOf(form.dbType) ?? "")} className={field} />
                                        <span className={errText}>{errors.port}</span>
                                    </label>
                                </div>
                                <label className={`${lbl} mt-3`}>Database
                                    <input value={form.databaseName} onChange={only("dbName", set("databaseName"))} disabled={busy} maxLength={128} autoComplete="off" spellCheck={false} placeholder="e.g. hostel_db" className={field} />
                                    <span className={errText}>{errors.databaseName}</span>
                                </label>
                                <label className="mt-3 flex items-center gap-2.5 text-sm text-ink-2">
                                    <input type="checkbox" checked={form.trust} onChange={(e) => patch({ trust: e.target.checked })} disabled={busy} className={checkbox} />
                                    Trust server certificate (testing only)
                                </label>
                                {form.trust && <p className="mt-2 text-xs text-warn-ink">Certificate check is off. Data stays encrypted, but Kavach cannot verify that it is the correct server. Do not use this in production.</p>}
                            </section>

                            <section className={card} aria-labelledby="ds-read">
                                <h3 id="ds-read" className={cardTitle}>
                                    <Icon name="eye" className="h-[18px] w-[18px]" />Read login
                                    {editing && <Pill tone={readSet ? "ok" : "muted"}>{readSet ? "Read set" : "Read not set"}</Pill>}
                                </h3>
                                <p className="mt-1 text-sm text-muted">Used for test, scan, suggestions, DSAR export. Must not be able to change data.</p>
                                <LoginFields idPrefix="disc" userLabel="Username" passLabel="Password" user={form.discUser} pass={form.discPass} onUser={set("discUser")} onPass={set("discPass")} userError={errors.discUser} passError={errors.discPass} disabled={busy} keepHint={keepDisc} userPlaceholder="e.g. kavach_read" />
                            </section>

                            <section className={card} aria-labelledby="ds-write">
                                <h3 id="ds-write" className={cardTitle}>
                                    <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                                    Write login (optional)
                                    {editing && <Pill tone={writeSet ? "ok" : "muted"}>{writeSet ? "Write set" : "Write not set"}</Pill>}
                                </h3>
                                <p className="mt-1 text-sm text-muted">Used only by erasure jobs after DPO approval. Grant UPDATE and DELETE on in-scope tables only.</p>
                                <LoginFields idPrefix="exec" userLabel="Username" passLabel="Password" user={form.execUser} pass={form.execPass} onUser={setExecUser} onPass={set("execPass")} userError={errors.execUser} passError={errors.execPass} disabled={execOff} keepHint={keepExec} userPlaceholder="e.g. kavach_write" />
                                {editing && saved?.hasExecution && (
                                    <label className="mt-3 flex items-center gap-2.5 text-sm text-ink-2">
                                        <input type="checkbox" checked={form.removeExecution} onChange={(e) => patch({ removeExecution: e.target.checked })} disabled={busy} className={checkbox} />
                                        Remove write login
                                    </label>
                                )}
                            </section>
                        </>
                    )}
                </div>

                <div className="mt-4"><Alert>{error}</Alert></div>
                <p className="mt-4 text-sm text-muted">Passwords are stored encrypted and never shown again. A changed username needs its password.</p>
                <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="submit" disabled={blocked} className={primaryBtn}>{action ? "Saving and testing..." : loading ? "Loading..." : internal ? "Save" : "Save and test"}</button>
                </div>
            </form>
        </Modal>
        {secretOpen && <ApiBridgeSecretModal source={{ id: source.id, name: form.name.trim() || saved?.name || source.name, hasApiBridgeSecret: !!saved?.hasApiBridgeSecret }} onClose={() => setSecretOpen(false)} onCreated={() => setSaved((x) => ({ ...x, hasApiBridgeSecret: true }))} />}
        </>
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
    const navigate = useNavigate();
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");
    const [flashTone, setFlashTone] = useState("success");
    const [secretFor, setSecretFor] = useState(null);
    const [grouped, setGrouped] = useState(false);
    const [testing, setTesting] = useState("");
    const [results, setResults] = useState({});
    const manage = canNow(["DataSource.Manage"]);

    const rows = useMemo(() => {
        const q = (query || "").trim().toLowerCase();
        return sources.rows.filter((s) => !q || [s.name, s.mode, s.health, labelOf(DB_TYPES, s.dbType), s.host, s.databaseName, s.serverVersion].some((v) => String(v ?? "").toLowerCase().includes(q)));
    }, [sources.rows, query]);

    const rowItems = useMemo(() => {
        if (!grouped) return rows.map((s) => ({ s }));
        const groups = new Map();
        for (const s of rows) {
            const direct = Number(s.dbType) !== 0 && !isApiBridge(s.mode) && !!s.host;
            const key = direct ? `${s.host.toLowerCase()}:${s.port ?? ""}:${s.dbType}` : "other";
            if (!groups.has(key)) groups.set(key, { key, direct, sample: s, list: [] });
            groups.get(key).list.push(s);
        }
        const ordered = [...groups.values()].sort((a, b) => (a.direct === b.direct ? a.key.localeCompare(b.key) : a.direct ? -1 : 1));
        return ordered.flatMap((g) => [{ header: true, ...g }, ...g.list.map((s) => ({ s }))]);
    }, [rows, grouped]);

    const done = (msg, test) => {
        setModal(null);
        setFlash(msg);
        setFlashTone(test && (!test.result.ok || test.result.warning) ? "warning" : "success");
        if (test) setResults((r) => ({ ...r, [test.id]: test.result }));
        onChanged();
    };

    const test = async (s) => {
        setTesting(s.id);
        setFlash("");
        setFlashTone("success");
        const res = await testDataSource(s.id);
        setTesting("");
        setResults((r) => ({ ...r, [s.id]: toResult(res) }));
        if (res.ok) onChanged();
    };

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="max-w-3xl text-sm text-ink-3">External and internal databases that hold personal data. Test a connection after adding or editing it; health shows Pending check until the first test.</p>
                <div className="flex gap-2">
                    <button type="button" onClick={() => setGrouped((g) => !g)} aria-pressed={grouped} className={ghostBtn}>{grouped ? "Ungroup" : "Group by server"}</button>
                    <button type="button" onClick={onChanged} disabled={sources.loading} className={ghostBtn}><Icon name="refresh" className={`h-4 w-4 ${sources.loading ? "animate-spin" : ""}`} />Refresh</button>
                    {manage && <button type="button" onClick={() => navigate("/dashboard/connectors/inventory")} className={ghostBtn}>Table inventory</button>}
                    {manage && <button type="button" onClick={() => navigate("/dashboard/connectors/new")} className={primaryBtn}>+ Add data source</button>}
                </div>
            </div>
            {flash && <Alert tone={flashTone} action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}
            <ErrorState error={sources.error} onRetry={onChanged} />
            <div className={`${panel} overflow-hidden`}>
                {sources.loading ? <Shimmer rows={3} /> : rows.length === 0 ? (
                    <Empty title={sources.rows.length ? "No data sources match this search" : sources.error ? "Data sources could not be loaded" : "No data sources yet"}>
                        {sources.rows.length || sources.error ? "Try another search." : 'Use "Add data source" to connect the first database.'}
                    </Empty>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[1040px]">
                            <thead className="bg-soft"><tr><th className={`${th} pl-5`}>Source</th><th className={th}>Type</th><th className={th}>Mode</th><th className={th}>Target</th><th className={th}>Logins</th><th className={th}>Health</th><th className={`${th} pr-5`} /></tr></thead>
                            <tbody className="divide-y divide-line">
                                {rowItems.map((it) => {
                                    if (it.header) {
                                        return (
                                            <tr key={`group-${it.key}`} className="bg-soft">
                                                <td colSpan={7} className={`${td} pl-5`}>
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <p className="font-semibold text-ink">
                                                            {it.direct ? <span className="break-all font-mono text-xs">{it.sample.host}{it.sample.port ? `:${it.sample.port}` : ""}</span> : "Other sources"}
                                                            <span className="ml-2 text-xs font-normal text-muted">{it.direct ? `${labelOf(DB_TYPES, it.sample.dbType)} · ` : "Internal, API Bridge or no host saved · "}{it.list.length} source{it.list.length === 1 ? "" : "s"}</span>
                                                        </p>
                                                        {manage && it.direct && <button type="button" onClick={() => navigate(`/dashboard/connectors/new?from=${encodeURIComponent(it.sample.id)}`)} className="text-sm font-semibold text-brand-ink hover:underline">Add more from this server</button>}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    }
                                    const s = it.s;
                                    const r = results[s.id];
                                    const internal = Number(s.dbType) === 0;
                                    const bridge = isApiBridge(s.mode);
                                    return (
                                        <tr key={s.id} className="align-top hover:bg-soft">
                                            <td className={`${td} pl-5`}><p className="font-medium text-ink">{s.name}</p><p className="text-xs text-muted">Added {formatDate(s.createdAt)}</p></td>
                                            <td className={td}>{labelOf(DB_TYPES, s.dbType)}{s.serverVersion && <span className="mt-0.5 block text-xs text-muted">{s.serverVersion}</span>}</td>
                                            <td className={td}>{internal ? "Built-in" : modeLabel(s.mode)}</td>
                                            <td className={td}>
                                                {internal ? <span className="text-muted">Kavach internal database</span>
                                                    : bridge ? <span className="text-muted">Data is pushed by the other system</span>
                                                    : s.host ? (
                                                        <>
                                                            <p className="break-all font-mono text-xs text-ink">{s.host}{s.port ? `:${s.port}` : ""}</p>
                                                            <p className="text-xs text-muted">{s.databaseName || "-"}</p>
                                                            {s.trustCert && <span className="mt-0.5 block text-xs text-warn-ink">Certificate not verified</span>}
                                                            <span className="mt-0.5 block text-xs text-muted">{s.lastScanAt ? `Tables scanned ${formatDate(s.lastScanAt)}` : "Tables not scanned yet"}</span>
                                                            {manage && <button type="button" onClick={() => navigate(`/dashboard/connectors/new?from=${encodeURIComponent(s.id)}`)} className="mt-1 block text-xs font-semibold text-brand-ink hover:underline">Add more from this server</button>}
                                                        </>
                                                    ) : <span className="text-xs font-medium text-warn-ink">Edit to add host details</span>}
                                            </td>
                                            <td className={td}>
                                                {internal ? <span className="text-muted">Not needed</span> : bridge ? (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        <Pill tone="info">Webhook</Pill>
                                                        <Pill tone={s.hasApiBridgeSecret ? "ok" : "warn"} title={s.hasApiBridgeSecret ? s.apiBridgeEndpointUrl || undefined : "A signing secret is needed to send erasure or DSAR requests to the other system"}>{s.hasApiBridgeSecret ? "Secret set" : "Secret missing"}</Pill>
                                                    </div>
                                                ) : (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        <Pill tone={s.hasDiscovery ? "ok" : "muted"} title={s.discoveryUser ? `Username: ${s.discoveryUser}` : undefined}>Read {s.hasDiscovery ? "set" : "not set"}</Pill>
                                                        <WriteBadge source={s} result={r} />
                                                        {(r?.discoveryCanWrite ?? s.discoveryCanWrite) === true && <Pill tone="warn" title="The last test showed that the read-only login can change data. Ask the DBA for a login that can only read.">Read login can write</Pill>}
                                                    </div>
                                                )}
                                            </td>
                                            <td className={td}>
                                                <Pill tone={HEALTH_TONE[String(s.health).toLowerCase()] || "muted"}>{healthLabel(s.health)}</Pill>
                                                <span className="mt-1 block text-xs text-muted">{s.checkedAt ? `Checked ${formatDate(s.checkedAt)}` : "Never checked"}</span>
                                                {r && <span className={`mt-1 block max-w-[260px] break-words text-xs ${r.ok ? "text-ok-ink" : isApiBridge(s.mode) ? "text-ink-3" : "text-bad-ink"}`}>{r.text}</span>}
                                                {r?.warning && <span className="mt-1 block max-w-[260px] break-words rounded-md border border-warn/30 bg-warn-soft px-2 py-1 text-xs font-medium text-warn-ink">{r.warning}</span>}
                                            </td>
                                            <td className={`${td} whitespace-nowrap pr-5 text-right`}>
                                                {!internal && !bridge && <button type="button" onClick={() => navigate(`/dashboard/connectors/inventory?source=${encodeURIComponent(s.id)}`)} className="mr-4 font-semibold text-brand-ink hover:underline">Tables</button>}
                                                {manage && bridge && <button type="button" onClick={() => setSecretFor(s)} className="mr-4 font-semibold text-brand-ink hover:underline">Signing secret</button>}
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
            {secretFor && <ApiBridgeSecretModal source={{ id: secretFor.id, name: secretFor.name, hasApiBridgeSecret: secretFor.hasApiBridgeSecret }} onClose={() => setSecretFor(null)} onCreated={onChanged} />}
            {modal?.kind === "delete" && <ConfirmDelete source={modal.item} onClose={() => setModal(null)} onDeleted={done} />}
        </>
    );
}