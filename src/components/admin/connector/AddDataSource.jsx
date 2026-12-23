import { useState } from "react";
import { CONNECTION_MODES, DB_TYPES, defaultPortOf, ENDPOINT_MAX, isApiBridge } from "../../../api/connector.js";
import { field, ghostBtn, panel } from "../../shared/ui.js";
import { only } from "../../../utils/validate.js";

const checkbox = "mt-0.5 h-4 w-4 shrink-0 rounded border-line-strong text-brand focus:ring-focus";

function Label({ children }) {
    return <span className="text-[13px] text-muted">{children}</span>;
}

export default function AddDataSource({ units = [], orgName = "", busy = "", locked = false, secretSet = false, onSecret, errors = {}, onTest, onSave }) {
    const [v, setV] = useState({
        name: "", orgUnitId: "", mode: "DirectTls", dbType: 2, host: "", port: String(defaultPortOf(2)), databaseName: "",
        discUser: "", discPass: "", trust: false,
        writeOpen: false, execUser: "", execPass: "", endpoint: "",
    });
    const set = (k) => (e) => setV((p) => ({ ...p, [k]: e.target.value }));
    const patch = (o) => setV((p) => ({ ...p, ...o }));
    const setEngine = (e) => {
        const dbType = Number(e.target.value);
        setV((p) => ({ ...p, dbType, port: String(defaultPortOf(dbType) ?? "") }));
    };
    const off = !!busy;
    const internal = Number(v.dbType) === 0;
    const bridge = isApiBridge(v.mode);
    const noConn = internal || bridge;

    return (
        <section className={`${panel} p-5 sm:p-6`} aria-labelledby="ads-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="ads-title" className="flex items-center gap-2.5 text-base font-semibold text-ink">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <ellipse cx="11" cy="5" rx="7" ry="3" /><path d="M4 5v6c0 1.7 3.1 3 7 3M4 11v6c0 1.7 3.1 3 7 3" /><path d="M18 14v6M15 17h6" />
                    </svg>
                    Add data source
                </h2>
                <p className="text-sm text-muted">Data connectors{orgName ? ` / ${orgName}` : ""}</p>
            </div>

            <div className="mt-4 grid gap-x-3.5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block sm:col-span-2 lg:col-span-3"><Label>Source name (optional)</Label>
                    <input className={field} value={v.name} onChange={set("name")} disabled={off} placeholder="e.g. Hostel database. Blank = database name" maxLength={120} autoComplete="off" />
                </label>
                <label className="block"><Label>Org unit</Label>
                    <select className={field} value={v.orgUnitId} onChange={set("orgUnitId")} disabled={off}>
                        <option value="">Whole organisation</option>
                        {units.map((u) => <option key={u.id} value={u.id}>{`${"— ".repeat(Math.max(0, u.depth - 1))}${u.name}`}</option>)}
                    </select>
                </label>
                <label className="block"><Label>Connector mode</Label>
                    <select className={field} value={v.mode} onChange={set("mode")} disabled={off || locked}>
                        {CONNECTION_MODES.map((m) => <option key={m.value} value={m.value} disabled={!m.enabled}>{m.label}{m.enabled ? "" : " (soon)"}</option>)}
                    </select>
                </label>
                <label className="block"><Label>Database engine</Label>
                    <select className={field} value={v.dbType} onChange={setEngine} disabled={off || locked}>{DB_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
                    {locked && <span className="mt-1 block text-xs text-muted">Cannot be changed after the source is saved.</span>}
                </label>

                {!noConn && (
                    <>
                        <label className="block"><Label>Host</Label>
                            <input className={field} value={v.host} onChange={only("host", set("host"))} disabled={off} placeholder="hosteldb.example.internal" autoComplete="off" spellCheck={false} maxLength={255} />
                        </label>
                        <label className="block"><Label>Port</Label>
                            <input className={field} value={v.port} onChange={only("port", set("port"))} disabled={off} inputMode="numeric" />
                        </label>
                        <label className="block"><Label>Database</Label>
                            <input className={field} value={v.databaseName} onChange={only("dbName", set("databaseName"))} disabled={off} autoComplete="off" spellCheck={false} maxLength={128} />
                        </label>
                        <label className="block"><Label>Read-only username</Label>
                            <input className={field} value={v.discUser} onChange={set("discUser")} disabled={off} autoComplete="off" spellCheck={false} />
                        </label>
                        <label className="block"><Label>Password</Label>
                            <input className={field} type="password" value={v.discPass} onChange={set("discPass")} disabled={off} autoComplete="new-password" maxLength={256} />
                        </label>
                    </>
                )}
            </div>

            {bridge ? (
                <div className="mt-4 space-y-3">
                    <label className="block"><Label>Endpoint address</Label>
                        <input className={field} value={v.endpoint} onChange={set("endpoint")} disabled={off} maxLength={ENDPOINT_MAX} inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://erp.college.edu/kavach" />
                        {errors.endpoint && <span className="mt-1 block text-xs text-bad-ink">{errors.endpoint}</span>}
                    </label>
                    <p className="text-sm text-muted">API Bridge: the other system sends data to Kavach with a webhook key (Data ingestion &gt; Systems that push people). No host, port, database or login is needed. The engine is for information only.</p>
                    <div className="flex flex-wrap items-center gap-3">
                        <button type="button" className={ghostBtn} disabled={off || !locked || !onSecret} onClick={onSecret}>Signing secret banao</button>
                        {locked ? <span className={`text-xs font-semibold ${secretSet ? "text-ok-ink" : "text-warn-ink"}`}>{secretSet ? "Secret set" : "Secret missing"}</span> : <span className="text-xs text-muted">Save the source first, then create its signing secret. The secret is shown only once.</span>}
                    </div>
                </div>
            ) : internal ? (
                <p className="mt-4 text-sm text-muted">Internal uses Kavach&apos;s own database. No host, port, database or login is needed.</p>
            ) : (
                <>
                    <p className="mt-4 flex items-center gap-2 text-sm text-muted">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                        TLS required. Password is encrypted on save and never shown again.
                    </p>

                    <label className="mt-3 flex items-start gap-2.5 text-sm text-ink-2">
                        <input type="checkbox" checked={v.trust} onChange={(e) => patch({ trust: e.target.checked })} disabled={off} className={checkbox} />
                        <span><span className="font-medium">Trust server certificate</span>
                            <span className="mt-0.5 block text-xs text-muted">The connection stays encrypted. Tick this only for a test server with a self-signed certificate: Kavach then cannot verify it reached the right server.</span>
                        </span>
                    </label>

                    {!v.writeOpen ? (
                        <button type="button" onClick={() => patch({ writeOpen: true })} disabled={off} className="mt-3 text-sm font-semibold text-brand-ink hover:underline disabled:opacity-50">+ Add write login</button>
                    ) : (
                        <fieldset className="mt-3 rounded-[12px] border border-line p-4">
                            <legend className="px-1.5 text-sm font-semibold text-ink">Write login (for erasure)</legend>
                            <p className="text-xs text-muted">Optional. Needed for erasure jobs: this login is allowed to mask, nullify or delete rows. Without it, erasure jobs fail.</p>
                            <div className="mt-3 grid gap-x-3.5 gap-y-3 sm:grid-cols-2">
                                <label className="block"><Label>Write username</Label>
                                    <input className={field} value={v.execUser} onChange={set("execUser")} disabled={off} placeholder="e.g. kavach_writer" autoComplete="off" spellCheck={false} maxLength={128} />
                                </label>
                                <label className="block"><Label>Password</Label>
                                    <input className={field} type="password" value={v.execPass} onChange={set("execPass")} disabled={off} autoComplete="new-password" maxLength={256} />
                                </label>
                            </div>
                            <button type="button" onClick={() => patch({ writeOpen: false, execUser: "", execPass: "" })} disabled={off} className="mt-3 text-sm font-semibold text-ink-3 hover:underline disabled:opacity-50">Do not add a write login</button>
                        </fieldset>
                    )}
                </>
            )}

            <div className="mt-4 flex flex-wrap gap-2.5">
                {!internal && <button type="button" className={ghostBtn} disabled={off} onClick={() => onTest?.(v)}>{busy === "test" ? "Testing..." : "Test connection"}</button>}
                <button type="button" className={ghostBtn} disabled={off} onClick={() => onSave?.(v)}>{busy === "save" ? "Saving..." : "Save source"}</button>
            </div>
        </section>
    );
}