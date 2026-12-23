import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { createDataSource, endpointProblem, explainConnectError, healthLabel, isApiBridge, getDataSources, testDataSource, updateDataSource } from "../../api/connector.js";
import { getOrgHierarchy } from "../../api/orgUnit.js";
import Alert from "../../components/shared/Alert.jsx";
import ApiBridgeSecretModal from "../../components/admin/connector/ApiBridgeSecret.jsx";
import AddDataSource from "../../components/admin/connector/AddDataSource.jsx";
import ServerDatabases from "../../components/admin/connector/ServerDatabases.jsx";
import MappingReview from "../../components/admin/connector/MappingReview.jsx";
import { Pill } from "../../components/admin/connector/bits.jsx";
import { flatten } from "../../utils/orgUnit.js";

export default function DataSourceNew() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const existing = params.get("source") || "";
    const fromId = params.get("from") || "";
    const [kind, setKind] = useState(fromId || params.get("mode") === "server" ? "server" : "single");
    const [units, setUnits] = useState([]);
    const [busy, setBusy] = useState("");
    const [msg, setMsg] = useState(null);
    const [savedId, setSavedId] = useState("");
    const [names, setNames] = useState({});
    const [secretOpen, setSecretOpen] = useState(false);
    const [secretSet, setSecretSet] = useState(false);

    useEffect(() => {
        let on = true;
        getOrgHierarchy().then((r) => { if (on && r.ok) setUnits(flatten(r.data)); });
        getDataSources().then((r) => { if (on && r.ok) setNames(Object.fromEntries(r.data.map((s) => [s.id, s.name]))); });
        return () => { on = false; };
    }, [savedId]);

    const check = (v) => {
        if (isApiBridge(v.mode)) return endpointProblem(v.endpoint);
        if (Number(v.dbType) === 0) return "";
        if (!v.host.trim()) return "Host is required.";
        if (/[\s'"`;]/.test(v.host.trim())) return "Host cannot contain spaces, quotes or semicolons.";
        const port = Number(v.port);
        if (!Number.isInteger(port) || port < 1 || port > 65535) return "Port must be a number from 1 to 65535.";
        if (!v.databaseName.trim()) return "Database is required.";
        if (!v.discUser.trim()) return "Read-only username is required.";
        if (!savedId && !v.discPass) return "Password is required.";
        if (v.writeOpen) {
            const eu = v.execUser.trim();
            if (!eu) return "Enter the write login username, or remove the write login.";
            if (eu.toLowerCase() === v.discUser.trim().toLowerCase()) return "The write login must be a different user from the read-only login.";
            if (!v.execPass) return "Write login password is required.";
        }
        return "";
    };

    const persist = async (v) => {
        const unit = units.find((u) => u.id === v.orgUnitId);
        const base = Number(v.dbType) === 0 ? "Internal (Kavach)" : isApiBridge(v.mode) ? "API Bridge" : v.databaseName.trim();
        const typed = (v.name || "").trim();
        const form = { ...v, name: typed || `${base}${unit ? ` (${unit.name})` : ""}` };
        const res = savedId ? await updateDataSource(savedId, form) : await createDataSource(form);
        if (!res.ok) { setMsg({ tone: "error", text: explainConnectError(res.error) || "Could not save the data source." }); return ""; }
        const id = savedId || res.data?.id;
        setSavedId(id);
        return id;
    };

    const run = async (kind, v) => {
        const problem = check(v);
        if (problem) { setMsg({ tone: "error", text: problem }); return; }
        setBusy(kind); setMsg(null);
        const id = await persist(v);
        if (id && Number(v.dbType) !== 0) {
            setBusy("test");
            const t = await testDataSource(id);
            if (isApiBridge(v.mode)) {
                setMsg(t.ok ? { tone: t.data.healthy && !t.data.warning ? "success" : "warning", text: `Saved. Status: ${healthLabel(t.data.status)}. ${t.data.message} ${t.data.warning}`.replace(/\s+/g, " ").trim() } : { tone: "warning", text: `Saved, but the status check failed: ${t.error || "no answer from the server."}` });
            } else if (t.ok && t.data.healthy) {
                const { executionHealthy, discoveryCanWrite, message, warning } = t.data;
                setMsg({ tone: executionHealthy === false || discoveryCanWrite === true ? "warning" : "success", text: `Saved. ${message} ${warning}`.trim(), badges: { executionHealthy, discoveryCanWrite } });
            } else {
                setMsg({ tone: "warning", text: `Saved, but the connection test failed: ${explainConnectError(t.error || t.data?.message) || "no answer from the server."}` });
            }
        } else if (id) {
            setMsg({ tone: "success", text: "Data source saved." });
        }
        setBusy("");
    };

    const sourceId = existing || savedId;

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <div>
                <Link to="/dashboard/connectors" className="text-sm font-semibold text-brand-ink hover:underline">← Back to Data connectors</Link>
                <h1 className="mt-2 text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">{existing ? "Column mapping" : "Add data source"}</h1>
            </div>
            {!existing && (
                <div className="inline-flex rounded-[12px] border border-line bg-soft p-1" role="tablist" aria-label="How to add">
                    {[["single", "One database"], ["server", "Choose databases from a server"]].map(([k, label]) => (
                        <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} disabled={!!busy} className={`rounded-[9px] px-4 py-2 text-sm font-semibold transition-colors ${kind === k ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}>{label}</button>
                    ))}
                </div>
            )}
            {!existing && kind === "server" && <ServerDatabases key={fromId || "manual"} units={units} fromId={fromId} onBack={() => setKind("single")} />}
            {!existing && kind === "single" && msg && (
                <Alert tone={msg.tone}>{msg.text}
                    {msg.badges && (
                        <span className="ml-2 inline-flex flex-wrap gap-1.5">
                            <Pill tone={msg.badges.executionHealthy === true ? "ok" : msg.badges.executionHealthy === false ? "bad" : "muted"}>{msg.badges.executionHealthy === true ? "Write OK" : msg.badges.executionHealthy === false ? "Write failed" : "Write not set"}</Pill>
                            {msg.badges.discoveryCanWrite === true && <Pill tone="warn">Read login can write</Pill>}
                        </span>
                    )}
                    {savedId && msg.tone !== "error" && <button type="button" onClick={() => navigate(`/dashboard/connectors/inventory?source=${savedId}`)} className="ml-3 font-semibold underline">Open Table inventory</button>}
                </Alert>
            )}
            {!existing && kind === "single" && <AddDataSource units={units} busy={busy} locked={!!savedId} secretSet={secretSet} onSecret={() => setSecretOpen(true)} onTest={(v) => run("test", v)} onSave={(v) => run("save", v)} />}
            {kind === "single" && secretOpen && savedId && <ApiBridgeSecretModal source={{ id: savedId, name: names[savedId] || "this source", hasApiBridgeSecret: secretSet }} onClose={() => setSecretOpen(false)} onCreated={() => setSecretSet(true)} />}
            {(existing || kind === "single") && sourceId && <MappingReview key={sourceId} dataSourceId={sourceId} sourceName={names[sourceId] || ""} onOpenInventory={() => navigate(`/dashboard/connectors/inventory?source=${sourceId}`)} />}

            {(existing || kind === "single") && sourceId && (
                <div className="flex justify-end">
                    <Link to="/dashboard/connectors?tab=versions" className="text-sm font-semibold text-brand-ink hover:underline">Mappings look right? Submit them for approval →</Link>
                </div>
            )}

        </div>
    );
}