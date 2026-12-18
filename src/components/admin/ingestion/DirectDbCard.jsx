import { useMemo, useState } from "react";
import { startDirectDbIngestion } from "../../../api/ingestion.js";
import { DB_TYPES } from "../../../api/connector.js";
import { canNow } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn } from "../../shared/ui.js";
import useBranches from "./useBranches.js";

const dbLabel = (value) => DB_TYPES.find((t) => t.value === Number(value))?.label ?? "Database";

// Loads people straight from a connected customer database (read-only login, page by page).
export default function DirectDbCard({ sources, ready, reason = "", checking = false, onStarted }) {
    const { allowed: canPickBranch, branches } = useBranches();
    const [sourceId, setSourceId] = useState("");
    const [schemaName, setSchemaName] = useState("");
    const [tableName, setTableName] = useState("");
    const [orgUnitId, setOrgUnitId] = useState("");
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    // Only real customer databases can be read: not the internal one, and only with a read-only login saved.
    const choices = useMemo(() => sources.rows.filter((s) => s.dbType >= 1 && s.hasDiscovery), [sources.rows]);
    const picked = choices.find((s) => s.id === sourceId);

    const start = async () => {
        setBusy(true);
        setError("");
        const res = await startDirectDbIngestion({ dataSourceId: sourceId, schemaName, tableName, orgUnitId });
        setBusy(false);
        setConfirming(false);
        if (res.ok) onStarted(res.data);
        else setError(res.error);
    };

    if (!canNow(["DataSource.View"])) {
        return (
            <section className={`${panel} p-6`}>
                <h2 className="text-lg font-semibold">Load from a database</h2>
                <p className="mt-2 text-sm text-ink-3">To pick a data source your role also needs the "View Data Sources" permission. Ask an administrator to add it in Roles &amp; permissions.</p>
            </section>
        );
    }

    return (
        <section className={`${panel} p-6`}>
            <h2 className="text-lg font-semibold">Load from a database</h2>
            <p className="mt-1 max-w-2xl text-sm text-ink-3">
                Kavach reads the people table of a connected database, one batch at a time, with the read-only login you already saved. It adds people who are new and updates the ones it already knows. No e-mails or passwords are sent: people set their own password the first time they sign in.
            </p>

            {sources.error && <div className="mt-4"><Alert>{sources.error}</Alert></div>}
            {error && <div className="mt-4"><Alert>{error}</Alert></div>}

            <div className="mt-5 grid gap-4 md:grid-cols-2">
                <label className="block text-xs font-semibold text-ink-2 md:col-span-2">
                    Data source
                    <select value={sourceId} onChange={(e) => setSourceId(e.target.value)} className={field} disabled={sources.loading}>
                        <option value="">{sources.loading ? "Loading data sources..." : "Choose a data source"}</option>
                        {choices.map((s) => <option key={s.id} value={s.id}>{s.name} ({dbLabel(s.dbType)})</option>)}
                    </select>
                    {!sources.loading && choices.length === 0 && !sources.error && (
                        <span className="mt-1.5 block text-xs font-normal text-muted">No readable data source yet. Add one with a read-only login under Data connectors.</span>
                    )}
                </label>

                <label className="block text-xs font-semibold text-ink-2">
                    Schema <span className="font-normal text-muted">(optional)</span>
                    <input value={schemaName} onChange={(e) => setSchemaName(e.target.value)} className={field} placeholder="dbo" autoComplete="off" />
                </label>
                <label className="block text-xs font-semibold text-ink-2">
                    Table <span className="font-normal text-muted">(optional)</span>
                    <input value={tableName} onChange={(e) => setTableName(e.target.value)} className={field} placeholder="students" autoComplete="off" />
                </label>
                <p className="-mt-2 text-xs text-muted md:col-span-2">Leave both empty when the data source has only one table with personal data mapped. If it has several, name the one that lists the people.</p>

                {canPickBranch && (
                    <label className="block text-xs font-semibold text-ink-2 md:col-span-2">
                        Put the new people in branch <span className="font-normal text-muted">(optional)</span>
                        <select value={orgUnitId} onChange={(e) => setOrgUnitId(e.target.value)} className={field}>
                            <option value="">Whole organisation</option>
                            {branches.map((b) => <option key={b.id} value={b.id}>{`${"\u00A0\u00A0".repeat(Math.max(0, b.depth - 1))}${b.name}`}</option>)}
                        </select>
                    </label>
                )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
                <button type="button" disabled={!sourceId || !ready || busy} onClick={() => setConfirming(true)} className={primaryBtn}>Start loading</button>
                {!ready && <span className="text-xs text-warn-ink">{checking ? "Checking if the pipeline is ready..." : reason || "Loading is paused until the pipeline is ready."}</span>}
            </div>
            <p className="mt-3 text-xs text-muted">Needs: the data source's personal-data columns are mapped (Data connectors, Field mappings) and the table has a lookup key column. Only one load per data source can run at a time.</p>

            {confirming && (
                <Modal title="Start loading" onClose={() => !busy && setConfirming(false)}>
                    <div className="mx-auto w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6">
                        <h3 className="pr-8 text-lg font-semibold text-ink">Start loading from {picked?.name}?</h3>
                        <p className="mt-2 text-sm text-ink-3">
                            Kavach will read {tableName ? `the table ${schemaName ? `${schemaName}.` : ""}${tableName}` : "the mapped people table"} from top to bottom. People who are new become data principals; people already known are updated with the latest details. This can take a while for millions of rows, and you can watch it under Loads.
                        </p>
                        <div className="mt-6 flex justify-end gap-3">
                            <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={ghostBtn}>Cancel</button>
                            <button type="button" onClick={start} disabled={busy} className={primaryBtn}>{busy ? "Starting..." : "Yes, start"}</button>
                        </div>
                    </div>
                </Modal>
            )}
        </section>
    );
}
