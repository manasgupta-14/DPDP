import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { getDataSources } from "../../api/connector.js";
import { acceptTableSuggestions, decideTable, getTableInventory, scanTables } from "../../api/tableInventory.js";
import { canNow } from "../../auth/access.js";
import Alert from "../../components/shared/Alert.jsx";
import TableInventory from "../../components/admin/connector/TableInventory.jsx";
import { field, ghostBtn } from "../../components/shared/ui.js";

const empty = { summary: null, items: [] };

export default function ConnectorInventory() {
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const [sources, setSources] = useState([]);
    const [loadingSources, setLoadingSources] = useState(true);
    const [data, setData] = useState(empty);
    const [busy, setBusy] = useState("");
    const [msg, setMsg] = useState(null);
    const sourceId = params.get("source") || "";
    const canScan = canNow(["DataSource.Manage"]);
    const canDecide = canNow(["Mapping.Manage"]);

    useEffect(() => {
        let on = true;
        getDataSources().then((r) => {
            if (!on) return;
            if (r.ok) setSources(r.data); else setMsg({ tone: "error", text: r.error || "Data sources could not be loaded." });
            setLoadingSources(false);
        });
        return () => { on = false; };
    }, []);

    const [filters, setFilters] = useState({ includeMissing: false, onlyNeedsReReview: false });

    const reload = useCallback(async () => {
        const r = await getTableInventory(sourceId, filters);
        if (r.ok) setData({ summary: r.data.summary, items: r.data.items || [] });
        else setMsg({ tone: "error", text: r.error || "Could not load the table inventory." });
    }, [sourceId, filters]);

    useEffect(() => {
        let on = true;
        if (!sourceId) return undefined;
        getTableInventory(sourceId, filters).then((r) => {
            if (!on) return;
            if (r.ok) setData({ summary: r.data.summary, items: r.data.items || [] });
            else setMsg({ tone: "error", text: r.error || "Could not load the table inventory." });
        });
        return () => { on = false; };
    }, [sourceId, filters]);

    const pick = (e) => { setMsg(null); setData(empty); setParams(e.target.value ? { source: e.target.value } : {}); };

    const scan = async () => {
        setBusy("scan"); setMsg(null);
        const r = await scanTables(sourceId);
        if (r.ok) { setMsg({ tone: "success", text: `Scan done: ${r.data.tablesFound} tables found, ${r.data.newTables} new, ${r.data.missingTables} missing${r.data.flaggedForReReview ? `, ${r.data.flaggedForReReview} flagged for re-review` : ""}.` }); await reload(); }
        else setMsg({ tone: "error", text: r.error || "The scan failed." });
        setBusy("");
    };

    const decide = async (t, decision, reason) => {
        setBusy("decide");
        const r = await decideTable(t.id, decision, reason);
        if (r.ok) await reload();
        setBusy("");
        return r.ok ? "" : r.error || "Could not save the decision.";
    };

    const acceptAll = async () => {
        setBusy("all"); setMsg(null);
        const r = await acceptTableSuggestions(sourceId);
        if (r.ok) { setMsg({ tone: "success", text: `${r.data.markedInScope} tables marked in scope, ${r.data.markedOutOfScope} out of scope, ${r.data.leftPending} left to decide.` }); await reload(); }
        else setMsg({ tone: "error", text: r.error || "Could not accept the suggestions." });
        setBusy("");
    };

    const current = sources.find((s) => s.id === sourceId);
    const scanTimes = data.items.map((t) => new Date(t.lastScannedAtUtc).getTime()).filter((n) => Number.isFinite(n));
    const lastScan = scanTimes.length ? new Date(Math.max(...scanTimes)).toLocaleString() : "";

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <div>
                <Link to="/dashboard/connectors" className="text-sm font-semibold text-brand-ink hover:underline">← Back to Data connectors</Link>
                <h1 className="mt-2 text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">Table inventory</h1>
            </div>

            <div className="flex flex-wrap items-end gap-3">
                <label className="block min-w-[260px]">
                    <span className="text-[13px] text-muted">Data source</span>
                    <select className={field} value={sourceId} onChange={pick} disabled={loadingSources}>
                        <option value="">{loadingSources ? "Loading..." : sources.length ? "Choose a data source" : "No data sources yet"}</option>
                        {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </label>
                <button type="button" className={ghostBtn} disabled={!sourceId || !canScan || !!busy} title={canScan ? undefined : "Needs the DataSource.Manage permission"} onClick={scan}>{busy === "scan" ? "Scanning..." : data.items.length ? "Re-scan tables" : "Scan tables"}</button>
                {!sources.length && !loadingSources && <Link to="/dashboard/connectors/new" className="pb-2.5 text-sm font-semibold text-brand-ink hover:underline">Add a data source</Link>}
            </div>

            {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
                {[["includeMissing", "Show tables missing from the latest scan"], ["onlyNeedsReReview", "Only tables that need review again"]].map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2">
                        <input type="checkbox" checked={filters[key]} onChange={(e) => setFilters((f) => ({ ...f, [key]: e.target.checked }))} />
                        {label}
                    </label>
                ))}
            </div>

            <TableInventory summary={data.summary} items={data.items} orgName={current?.name || ""} scannedAt={lastScan} canDecide={canDecide} busy={!!busy} onDecide={decide} onAcceptAll={acceptAll} onContinue={() => navigate(`/dashboard/connectors/new?source=${sourceId}`)} />
        </div>
    );
}
