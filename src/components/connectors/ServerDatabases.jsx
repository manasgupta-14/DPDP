import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { bulkCreateDataSources, DB_TYPES, defaultPortOf, discoverDatabases, explainConnectError, getDataSource, healthLabel, HEALTH_TONE, testDataSource } from "../../api/connector.js";
import Alert from "../shared/Alert.jsx";
import { field, ghostBtn, panel, primaryBtn } from "../shared/ui.js";
import { Pill } from "../admin/connector/bits.jsx";
import { only } from "../../utils/validate.js";

const checkbox = "h-4 w-4 shrink-0 rounded border-line-strong text-brand focus:ring-focus disabled:opacity-50";
const ENGINES = DB_TYPES.filter((t) => t.value !== 0);

function Label({ children }) {
    return <span className="text-[13px] text-muted">{children}</span>;
}

const unitLabel = (u) => `${"— ".repeat(Math.max(0, u.depth - 1))}${u.name}`;

export default function ServerDatabases({ units = [], fromId = "", onBack }) {
    const [v, setV] = useState({ dbType: 2, host: "", port: String(defaultPortOf(2)), trust: false, discUser: "", discPass: "", writeOpen: false, execUser: "", execPass: "", orgUnitId: "" });
    const [origin, setOrigin] = useState(null);
    const [originError, setOriginError] = useState("");
    const [found, setFound] = useState(null);
    const [rows, setRows] = useState({});
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [outcome, setOutcome] = useState(null);

    const fromMode = !!fromId;
    const off = !!busy;

    useEffect(() => {
        if (!fromId) return undefined;
        let active = true;
        getDataSource(fromId).then((res) => {
            if (!active) return;
            if (res.ok) {
                setOrigin(res.data);
                setV((p) => ({ ...p, dbType: Number(res.data.dbType), orgUnitId: res.data.orgUnitId || "" }));
            } else setOriginError(res.error || "Could not load this data source.");
        });
        return () => { active = false; };
    }, [fromId]);

    const set = (k) => (e) => {
        setV((p) => ({ ...p, [k]: e.target.value }));
        setFound(null);
        setOutcome(null);
    };
    const patch = (o) => {
        setV((p) => ({ ...p, ...o }));
        setFound(null);
        setOutcome(null);
    };
    const setEngine = (e) => {
        const dbType = Number(e.target.value);
        patch({ dbType, port: String(defaultPortOf(dbType) ?? "") });
    };

    const connectionProblem = () => {
        if (fromMode) return origin ? "" : "The source is still loading.";
        if (!v.host.trim()) return "Host is required.";
        if (/[\s'"`;]/.test(v.host.trim())) return "Host cannot contain spaces, quotes or semicolons.";
        const port = Number(v.port);
        if (!Number.isInteger(port) || port < 1 || port > 65535) return "Port must be a number from 1 to 65535.";
        if (!v.discUser.trim()) return "Read-only username is required.";
        if (!v.discPass) return "Password is required.";
        if (v.writeOpen) {
            const eu = v.execUser.trim();
            if (!eu) return "Enter the write login username, or remove the write login.";
            if (eu.toLowerCase() === v.discUser.trim().toLowerCase()) return "The write login must be a different user from the read-only login.";
            if (!v.execPass) return "Write login password is required.";
        }
        return "";
    };

    const discover = async () => {
        const problem = connectionProblem();
        if (problem) return setError(problem);
        setBusy("discover");
        setError("");
        setOutcome(null);
        const res = await discoverDatabases({ ...v, fromDataSourceId: fromId });
        setBusy("");
        if (!res.ok) return setError(explainConnectError(res.error) || "Could not list the databases on this server.");
        setFound(res.data);
        setRows(Object.fromEntries(res.data.map((d) => [d.name, { picked: false, sourceName: "", orgUnitId: "" }])));
        if (!res.data.length) setError("No databases were found on this server for this login.");
    };

    const free = useMemo(() => (found || []).filter((d) => !d.added), [found]);
    const picked = free.filter((d) => rows[d.name]?.picked);
    const allPicked = free.length > 0 && picked.length === free.length;

    const setRow = (name, changes) => setRows((r) => ({ ...r, [name]: { ...r[name], ...changes } }));
    const toggleAll = () => setRows((r) => Object.fromEntries(Object.entries(r).map(([n, x]) => [n, free.some((d) => d.name === n) ? { ...x, picked: !allPicked } : x])));

    const tooLong = picked.find((d) => (rows[d.name].sourceName || "").trim().length > 120);

    const runTests = async (list) => {
        for (const item of list) {
            setOutcome((o) => ({ ...o, results: o.results.map((r) => (r.dataSourceId === item.dataSourceId ? { ...r, test: { state: "running" } } : r)) }));
            const t = await testDataSource(item.dataSourceId);
            const test = t.ok
                ? { state: "done", healthy: t.data.healthy, status: t.data.status, message: t.data.message, warning: t.data.warning }
                : { state: "done", healthy: false, status: "", message: explainConnectError(t.error) || "The test could not run.", warning: "" };
            setOutcome((o) => ({ ...o, results: o.results.map((r) => (r.dataSourceId === item.dataSourceId ? { ...r, test } : r)) }));
        }
    };

    const submit = async () => {
        if (!picked.length) return setError("Tick at least one database.");
        if (tooLong) return setError(`Source name for "${tooLong.name}" can be at most 120 characters.`);
        const problem = connectionProblem();
        if (problem) return setError(problem);
        setBusy("bulk");
        setError("");
        const res = await bulkCreateDataSources({
            ...v,
            fromDataSourceId: fromId,
            databases: picked.map((d) => ({ databaseName: d.name, sourceName: rows[d.name].sourceName, orgUnitId: rows[d.name].orgUnitId })),
        });
        if (!res.ok) {
            setBusy("");
            return setError(explainConnectError(res.error) || "Could not add the databases.");
        }
        const results = res.data.results.map((r) => ({ ...r, test: r.success && r.dataSourceId ? { state: "waiting" } : null }));
        setOutcome({ created: res.data.created, failed: res.data.failed, results });
        setFound(null);
        setBusy("test");
        await runTests(results.filter((r) => r.test));
        setBusy("");
    };

    const again = () => {
        setOutcome(null);
        discover();
    };

    const originName = origin ? `${origin.host}${origin.port ? `:${origin.port}` : ""}` : "";

    return (
        <section className={`${panel} p-5 sm:p-6`} aria-labelledby="sd-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="sd-title" className="text-base font-semibold text-ink">Server se databases chuno</h2>
                <button type="button" onClick={onBack} disabled={off} className="text-sm font-semibold text-brand-ink hover:underline disabled:opacity-50">Add a single database instead</button>
            </div>

            {fromMode ? (
                <div className="mt-4">
                    {originError && <Alert>{originError}</Alert>}
                    {origin && (
                        <div className="rounded-[12px] border border-line bg-soft px-4 py-3 text-sm text-ink-3">
                            <p className="font-semibold text-ink">{originName}</p>
                            <p className="mt-0.5">{DB_TYPES.find((t) => t.value === Number(origin.dbType))?.label} · the saved read login of &quot;{origin.name}&quot; is used, so no password is needed again.</p>
                        </div>
                    )}
                </div>
            ) : (
                <div className="mt-4 grid gap-x-3.5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                    <label className="block"><Label>Database engine</Label>
                        <select className={field} value={v.dbType} onChange={setEngine} disabled={off}>{ENGINES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
                    </label>
                    <label className="block"><Label>Host</Label>
                        <input className={field} value={v.host} onChange={only("host", set("host"))} disabled={off} placeholder="hosteldb.example.internal" autoComplete="off" spellCheck={false} maxLength={255} />
                    </label>
                    <label className="block"><Label>Port</Label>
                        <input className={field} value={v.port} onChange={only("port", set("port"))} disabled={off} inputMode="numeric" />
                    </label>
                    <label className="block"><Label>Read-only username</Label>
                        <input className={field} value={v.discUser} onChange={set("discUser")} disabled={off} autoComplete="off" spellCheck={false} />
                    </label>
                    <label className="block"><Label>Password</Label>
                        <input className={field} type="password" value={v.discPass} onChange={set("discPass")} disabled={off} autoComplete="new-password" maxLength={256} />
                    </label>
                    <label className="flex items-end gap-2.5 pb-2.5 text-sm text-ink-2">
                        <input type="checkbox" checked={v.trust} onChange={(e) => patch({ trust: e.target.checked })} disabled={off} className={checkbox} />
                        Trust server certificate (testing only)
                    </label>
                    <label className="flex items-center gap-2.5 text-sm text-ink-2 sm:col-span-2 lg:col-span-3">
                        <input type="checkbox" checked={v.writeOpen} onChange={(e) => patch({ writeOpen: e.target.checked })} disabled={off} className={checkbox} />
                        Add a write login for every database (optional)
                    </label>
                    {v.writeOpen && (
                        <>
                            <label className="block"><Label>Write username</Label>
                                <input className={field} value={v.execUser} onChange={set("execUser")} disabled={off} autoComplete="off" spellCheck={false} />
                            </label>
                            <label className="block"><Label>Write password</Label>
                                <input className={field} type="password" value={v.execPass} onChange={set("execPass")} disabled={off} autoComplete="new-password" maxLength={256} />
                            </label>
                        </>
                    )}
                </div>
            )}

            {v.trust && !fromMode && <p className="mt-2 text-xs text-warn-ink">Certificate check is off. The data stays encrypted, but Kavach cannot verify it reached the right server. Do not use this in production.</p>}

            <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" onClick={discover} disabled={off || (fromMode && !origin)} className={primaryBtn}>{busy === "discover" ? "Searching..." : "Databases dhoondho"}</button>
                <label className="flex items-center gap-2 text-sm text-ink-2">
                    <span className="text-muted">Default org unit</span>
                    <select className={`${field} !w-auto`} value={v.orgUnitId} onChange={(e) => setV((p) => ({ ...p, orgUnitId: e.target.value }))} disabled={off}>
                        <option value="">Whole organisation</option>
                        {units.map((u) => <option key={u.id} value={u.id}>{unitLabel(u)}</option>)}
                    </select>
                </label>
            </div>

            {error && <div className="mt-4"><Alert>{error}</Alert></div>}

            {found && found.length > 0 && (
                <div className="mt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm text-ink-3">{found.length} database{found.length === 1 ? "" : "s"} found, {free.length} can be added.</p>
                        <button type="button" onClick={toggleAll} disabled={off || free.length === 0} className="text-sm font-semibold text-brand-ink hover:underline disabled:opacity-50">{allPicked ? "Clear selection" : "Select all"}</button>
                    </div>
                    <div className="mt-2 overflow-x-auto rounded-lg border border-line">
                        <table className="w-full min-w-[720px]">
                            <thead className="bg-soft"><tr>
                                <th className="w-10 py-3 pl-4" />
                                <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted">Database</th>
                                <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted">Source name (optional)</th>
                                <th className="px-3 py-3 pr-4 text-left text-xs font-semibold uppercase tracking-wider text-muted">Branch (optional)</th>
                            </tr></thead>
                            <tbody className="divide-y divide-line">
                                {found.map((d) => {
                                    const row = rows[d.name] || { picked: false, sourceName: "", orgUnitId: "" };
                                    return (
                                        <tr key={d.name} className={d.added ? "bg-soft/60" : ""}>
                                            <td className="py-3 pl-4"><input type="checkbox" className={checkbox} checked={!d.added && row.picked} disabled={d.added || off} onChange={(e) => setRow(d.name, { picked: e.target.checked })} aria-label={`Select ${d.name}`} /></td>
                                            <td className="px-3 py-3 text-sm font-medium text-ink">
                                                {d.name}
                                                {d.added && <span className="mt-0.5 block text-xs font-normal text-muted">Already added: {d.addedAs || d.name}</span>}
                                            </td>
                                            <td className="px-3 py-2">
                                                {!d.added && <input className={field} value={row.sourceName} onChange={(e) => setRow(d.name, { sourceName: e.target.value })} disabled={off || !row.picked} maxLength={120} placeholder={d.name} autoComplete="off" />}
                                            </td>
                                            <td className="px-3 py-2 pr-4">
                                                {!d.added && (
                                                    <select className={field} value={row.orgUnitId} onChange={(e) => setRow(d.name, { orgUnitId: e.target.value })} disabled={off || !row.picked}>
                                                        <option value="">Same as default</option>
                                                        {units.map((u) => <option key={u.id} value={u.id}>{unitLabel(u)}</option>)}
                                                    </select>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <div className="mt-4 flex justify-end">
                        <button type="button" onClick={submit} disabled={off || picked.length === 0} className={primaryBtn}>{busy === "bulk" ? "Adding..." : `Chune hue jodo (${picked.length})`}</button>
                    </div>
                </div>
            )}

            {outcome && (
                <div className="mt-5 space-y-3">
                    <Alert tone={outcome.failed > 0 ? "warning" : "success"}>{outcome.created} added, {outcome.failed} failed.{busy === "test" ? " Testing the new sources..." : ""}</Alert>
                    <div className="overflow-x-auto rounded-lg border border-line">
                        <table className="w-full min-w-[720px]">
                            <thead className="bg-soft"><tr>
                                <th className="px-3 py-3 pl-4 text-left text-xs font-semibold uppercase tracking-wider text-muted">Database</th>
                                <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted">Result</th>
                                <th className="px-3 py-3 pr-4 text-left text-xs font-semibold uppercase tracking-wider text-muted">Test connection</th>
                            </tr></thead>
                            <tbody className="divide-y divide-line">
                                {outcome.results.map((r) => (
                                    <tr key={`${r.databaseName}-${r.dataSourceId}`} className="align-top">
                                        <td className="px-3 py-3 pl-4 text-sm font-medium text-ink">{r.databaseName}{r.sourceName && r.sourceName !== r.databaseName && <span className="mt-0.5 block text-xs font-normal text-muted">{r.sourceName}</span>}</td>
                                        <td className="px-3 py-3 text-sm">
                                            {r.success ? <Pill tone="ok">Added</Pill> : <><Pill tone="bad">Failed</Pill><span className="mt-1 block max-w-[320px] break-words text-xs text-bad-ink">{explainConnectError(r.error) || "This database could not be added."}</span></>}
                                        </td>
                                        <td className="px-3 py-3 pr-4 text-sm">
                                            {!r.test ? "-" : r.test.state === "waiting" ? <span className="text-xs text-muted">Waiting</span> : r.test.state === "running" ? <span className="text-xs text-muted">Testing...</span> : (
                                                <>
                                                    <Pill tone={r.test.healthy ? "ok" : HEALTH_TONE[String(r.test.status).toLowerCase()] || "bad"}>{r.test.healthy ? "Healthy" : healthLabel(r.test.status) || "Failed"}</Pill>
                                                    {r.test.message && <span className={`mt-1 block max-w-[320px] break-words text-xs ${r.test.healthy ? "text-ok-ink" : "text-bad-ink"}`}>{r.test.message}</span>}
                                                    {r.test.warning && <span className="mt-1 block max-w-[320px] break-words rounded-md border border-warn/30 bg-warn-soft px-2 py-1 text-xs font-medium text-warn-ink">{r.test.warning}</span>}
                                                    {r.dataSourceId && <Link to={`/dashboard/connectors/inventory?source=${encodeURIComponent(r.dataSourceId)}`} className="mt-1 block text-xs font-semibold text-brand-ink hover:underline">Table inventory</Link>}
                                                </>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2.5">
                        <button type="button" onClick={again} disabled={off} className={ghostBtn}>Discover again</button>
                        <Link to="/dashboard/connectors" className={primaryBtn}>Go to Data connectors</Link>
                    </div>
                </div>
            )}
        </section>
    );
}
