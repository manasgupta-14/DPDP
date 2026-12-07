import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import Alert from "../../components/shared/Alert.jsx";
import DataSourcesTab from "../../components/admin/connector/DataSourcesTab.jsx";
import IdentityTab from "../../components/admin/connector/IdentityTab.jsx";
import JobsTab from "../../components/admin/connector/JobsTab.jsx";
import LegalHoldsTab from "../../components/admin/connector/LegalHoldsTab.jsx";
import MappingsTab from "../../components/admin/connector/MappingsTab.jsx";
import { useDataSources } from "../../components/admin/connector/helpers.js";

const TABS = [
    ["jobs", "Compliance jobs"],
    ["sources", "Data sources"],
    ["mappings", "Field mappings"],
    ["identity", "Identity links"],
    ["holds", "Legal holds"],
];

export default function DataConnectors() {
    const { query = "" } = useOutletContext() || {};
    const [tab, setTab] = useState("jobs");
    const sources = useDataSources();

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <div>
                <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">Data connectors</h1>
                <p className="mt-1 max-w-3xl text-sm text-ink-3">Connect the databases that hold personal data, say which columns are personal, and run erasure and export jobs across all of them. Every job is previewed first and needs an approval before anything changes. Legal holds always win.</p>
            </div>

            <div className="flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Sections">
                {TABS.map(([key, label]) => (
                    <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold transition ${tab === key ? "border-brand text-brand-ink" : "border-transparent text-ink-3 hover:text-ink"}`}>
                        {label}
                    </button>
                ))}
            </div>

            {tab !== "sources" && sources.error && <Alert action={<button type="button" onClick={sources.reload} className="shrink-0 font-semibold underline">Retry</button>}>Data sources could not be loaded: {sources.error}</Alert>}

            {tab === "jobs" && <JobsTab sources={sources} query={query} />}
            {tab === "sources" && <DataSourcesTab sources={sources} query={query} onChanged={sources.reload} />}
            {tab === "mappings" && <MappingsTab sources={sources} query={query} />}
            {tab === "identity" && <IdentityTab sources={sources} />}
            {tab === "holds" && <LegalHoldsTab sources={sources} query={query} />}
        </div>
    );
}
