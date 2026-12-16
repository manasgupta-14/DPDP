import { useState } from "react";
import { CONNECTION_MODES, DB_TYPES, defaultPortOf } from "../../api/connector.js";
import { field, ghostBtn, panel } from "../shared/ui.js";
import { only } from "../../utils/validate.js";

const ENGINES = DB_TYPES.filter((t) => t.value !== 0);

function Label({ children }) {
    return <span className="text-[13px] text-muted">{children}</span>;
}

// units = [{ id, name, depth }]. onTest / onSave get the form values and return nothing; the page shows the result.
export default function AddDataSource({ units = [], orgName = "", busy = "", onTest, onSave }) {
    const [v, setV] = useState({ orgUnitId: "", mode: "DirectTls", dbType: 2, host: "", port: String(defaultPortOf(2)), databaseName: "", discUser: "", discPass: "", trust: false });
    const set = (k) => (e) => setV((p) => ({ ...p, [k]: e.target.value }));
    const setEngine = (e) => setV((p) => ({ ...p, dbType: Number(e.target.value), port: String(defaultPortOf(e.target.value)) }));
    const off = !!busy;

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
                <label className="block"><Label>Org unit</Label>
                    <select className={field} value={v.orgUnitId} onChange={set("orgUnitId")} disabled={off}>
                        <option value="">Whole organisation</option>
                        {units.map((u) => <option key={u.id} value={u.id}>{`${"— ".repeat(Math.max(0, u.depth - 1))}${u.name}`}</option>)}
                    </select>
                </label>
                <label className="block"><Label>Connector mode</Label>
                    <select className={field} value={v.mode} onChange={set("mode")} disabled={off}>
                        {CONNECTION_MODES.map((m) => <option key={m.value} value={m.value} disabled={!m.enabled}>{m.label}{m.enabled ? "" : " (soon)"}</option>)}
                    </select>
                </label>
                <label className="block"><Label>Database engine</Label>
                    <select className={field} value={v.dbType} onChange={setEngine} disabled={off}>{ENGINES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
                </label>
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
            </div>

            <p className="mt-4 flex items-center gap-2 text-sm text-muted">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                TLS required. Password is encrypted on save and never shown again.
            </p>

            <div className="mt-4 flex flex-wrap gap-2.5">
                <button type="button" className={ghostBtn} disabled={off} onClick={() => onTest?.(v)}>{busy === "test" ? "Testing..." : "Test connection"}</button>
                <button type="button" className={ghostBtn} disabled={off} onClick={() => onSave?.(v)}>{busy === "save" ? "Saving..." : "Save source"}</button>
            </div>
        </section>
    );
}
