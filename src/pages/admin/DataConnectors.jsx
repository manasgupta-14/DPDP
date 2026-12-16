import { useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import Alert from "../../components/shared/Alert.jsx";
import { canNow } from "../../auth/access.js";
import { AccessDenied } from "../../components/admin/connector/bits.jsx";
import DataSourcesTab from "../../components/admin/connector/DataSourcesTab.jsx";
import IdentityTab from "../../components/admin/connector/IdentityTab.jsx";
import JobsTab from "../../components/admin/connector/JobsTab.jsx";
import LegalHoldsTab from "../../components/admin/connector/LegalHoldsTab.jsx";
import MappingsTab from "../../components/admin/connector/MappingsTab.jsx";
import VersionsTab from "../../components/admin/connector/VersionsTab.jsx";
import SyncTab from "../../components/admin/connector/SyncTab.jsx";
import { useDataSources } from "../../components/admin/connector/helpers.js";

// [key, label, permission needed to see the tab]. A tab is hidden when the role lacks its permission (R1).
// Legal holds have no permission on the backend; they follow the compliance-job permissions.
const TABS = [
    ["sources", "Data sources", ["DataSource.View"]],
    ["mappings", "Field mappings", ["DataSource.View"]],
    ["versions", "Mapping approval", ["DataSource.View"]],
    ["sync", "Schema sync", ["DataSource.View"]],
    ["identity", "Identity links", ["IdentityMap.Manage"]],
    ["holds", "Legal holds", ["ComplianceJob.View"]],
    ["jobs", "Compliance jobs", ["ComplianceJob.View"]],
];

export default function DataConnectors() {
    const { query = "" } = useOutletContext() || {};
    const [params] = useSearchParams();
    const visible = TABS.filter(([, , perm]) => canNow(perm));
    // Supports deep links such as /dashboard/connectors?tab=versions (used by the "Add data source" wizard).
    const [picked, setTab] = useState(() => (TABS.some(([key]) => key === params.get("tab")) ? params.get("tab") : "sources"));
    const tab = visible.some(([key]) => key === picked) ? picked : visible[0]?.[0];
    const sources = useDataSources();
    const canSeeSources = canNow(["DataSource.View"]);

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <div>
                <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">Data connectors</h1>
                <p className="mt-1 max-w-3xl text-sm text-ink-3">Connect the databases that hold personal data, say which columns are personal, and run erasure and export jobs across all of them. Every job is previewed first and needs an approval before anything changes. Legal holds always win.</p>
            </div>

            <div className="flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Sections">
                {visible.map(([key, label]) => (
                    <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold transition ${tab === key ? "border-brand text-brand-ink" : "border-transparent text-ink-3 hover:text-ink"}`}>
                        {label}
                    </button>
                ))}
            </div>

            {!visible.length && <div className="rounded-2xl border border-line bg-surface"><AccessDenied>Your role does not include any Data connector permission (DataSource.View, ComplianceJob.View, IdentityMap.Manage ...). Ask an administrator to add them in Roles &amp; permissions.</AccessDenied></div>}

            {canSeeSources && tab !== "sources" && sources.error && <Alert action={<button type="button" onClick={sources.reload} className="shrink-0 font-semibold underline">Retry</button>}>Data sources could not be loaded: {sources.error}</Alert>}

            {tab === "jobs" && <JobsTab sources={sources} query={query} />}
            {tab === "sources" && <DataSourcesTab sources={sources} query={query} onChanged={sources.reload} />}
            {tab === "mappings" && <MappingsTab sources={sources} query={query} />}
            {tab === "versions" && <VersionsTab sources={sources} query={query} />}
            {tab === "sync" && <SyncTab sources={sources} />}
            {tab === "identity" && <IdentityTab sources={sources} />}
            {tab === "holds" && <LegalHoldsTab sources={sources} query={query} />}
        </div>
    );
}
