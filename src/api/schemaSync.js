import { apiFetch as rawFetch } from "./client.js";
import { requiredPermission } from "./permissionMap.js";
import { asArray } from "../utils/breach.js";

// Backend: SchemaSyncController (/api/SchemaSync). Step 5 of the Direct DB connector: scheduled
// re-scan of a source and drift findings against its approved mapping version.
export const DENIED_PREFIX = "Access denied.";
export const isDenied = (error) => typeof error === "string" && error.startsWith(DENIED_PREFIX);

async function apiFetch(path, opts = {}) {
    const res = await rawFetch(path, opts);
    if (res.ok || res.status !== 403) return res;
    const perm = requiredPermission(opts.method || "GET", path);
    return { ...res, denied: true, error: `${DENIED_PREFIX} ${perm ? `Your role does not have the "${perm}" permission.` : "Your role does not have permission for this."} Ask an administrator to add it in Roles & permissions.` };
}

const seg = (id) => encodeURIComponent(id);
const pick = (o, ...keys) => {
    for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null) return o[k];
    return null;
};
const str = (o, ...k) => String(pick(o, ...k) ?? "");
const cap = (k) => k.charAt(0).toUpperCase() + k.slice(1);
const g = (o, k) => pick(o, k, cap(k));
const toNum = (table, v, fallback = 0) => {
    if (typeof v === "number") return v;
    const hit = table.find((t) => String(t.key).toLowerCase() === String(v ?? "").toLowerCase());
    return hit ? hit.value : fallback;
};

export const RUN_STATUSES = [
    { value: 0, key: "Running", label: "Running", tone: "info" },
    { value: 1, key: "Succeeded", label: "Succeeded", tone: "ok" },
    { value: 2, key: "Failed", label: "Failed", tone: "bad" },
];
export const RUN_TRIGGERS = [
    { value: 0, key: "Scheduled", label: "Scheduled" },
    { value: 1, key: "Manual", label: "Manual" },
];
export const runStatusLabel = (v) => RUN_STATUSES.find((t) => t.value === toNum(RUN_STATUSES, v, -1))?.label ?? String(v ?? "-");
export const runStatusTone = (v) => RUN_STATUSES.find((t) => t.value === toNum(RUN_STATUSES, v, -1))?.tone ?? "muted";
export const runTriggerLabel = (v) => RUN_TRIGGERS.find((t) => t.value === toNum(RUN_TRIGGERS, v, -1))?.label ?? String(v ?? "-");

export const DRIFT_KINDS = {
    1: "A table in the approved mappings is gone from the source",
    2: "A column in the approved mappings is gone from its table",
    3: "The lookup key column no longer exists",
    4: "A mapped column now has a different data type than when it was approved",
    5: "The approved snapshot no longer matches its stored hash",
    6: "A new table that looks like personal data appeared",
    7: "New columns that look like personal data appeared",
    8: "Kavach now classifies an already-decided table differently",
};
export const driftKindLabel = (v) => DRIFT_KINDS[Number(v)] ?? `Kind ${v}`;
export const DRIFT_STATUSES = [
    { value: 0, key: "Open", label: "Open" },
    { value: 1, key: "Acknowledged", label: "Acknowledged" },
    { value: 2, key: "Resolved", label: "Resolved" },
];
export const driftStatusLabel = (v) => DRIFT_STATUSES.find((t) => t.value === toNum(DRIFT_STATUSES, v, -1))?.label ?? String(v ?? "-");

function normSettings(s) {
    if (!s) return null;
    return {
        syncEnabled: !!g(s, "syncEnabled"),
        intervalHours: Number(g(s, "intervalHours") ?? 0),
        usesDefaultInterval: !!g(s, "usesDefaultInterval"),
        lastAttemptAt: g(s, "lastSyncAttemptAtUtc"),
        lastStatus: str(s, "lastSyncStatus", "LastSyncStatus"),
        consecutiveFailures: Number(g(s, "consecutiveFailures") ?? 0),
        nextDueAt: g(s, "nextSyncDueAtUtc"),
    };
}

function normRun(r) {
    if (!r) return null;
    return {
        id: str(r, "id", "Id"),
        dataSourceId: str(r, "dataSourceId", "DataSourceId"),
        trigger: toNum(RUN_TRIGGERS, g(r, "trigger"), 0),
        triggeredBy: g(r, "triggeredByUserId") ? str(r, "triggeredByUserId") : "",
        status: toNum(RUN_STATUSES, g(r, "status"), 0),
        startedAt: g(r, "startedAtUtc"),
        completedAt: g(r, "completedAtUtc"),
        tablesFound: Number(g(r, "tablesFound") ?? 0),
        newTables: Number(g(r, "newTables") ?? 0),
        missingTables: Number(g(r, "missingTables") ?? 0),
        flaggedForReReview: Number(g(r, "flaggedForReReview") ?? 0),
        suggestionsRefreshed: !!g(r, "suggestionsRefreshed"),
        newSuggestions: Number(g(r, "newSuggestions") ?? 0),
        mappingVersionNumber: g(r, "mappingVersionNumber"),
        newFindings: Number(g(r, "newFindings") ?? 0),
        resolvedFindings: Number(g(r, "resolvedFindings") ?? 0),
        openBlocking: Number(g(r, "openBlocking") ?? 0),
        openWarnings: Number(g(r, "openWarnings") ?? 0),
        errorMessage: str(r, "errorMessage", "ErrorMessage"),
    };
}

function normStatus(s) {
    return {
        dataSourceId: str(s, "dataSourceId", "DataSourceId"),
        settings: normSettings(g(s, "settings")),
        lastRun: normRun(g(s, "lastRun")),
        approvedVersionNumber: g(s, "approvedVersionNumber"),
        openBlocking: Number(g(s, "openBlocking") ?? 0),
        openWarnings: Number(g(s, "openWarnings") ?? 0),
        erasureBlocked: !!g(s, "erasureBlocked"),
    };
}

function normFinding(f) {
    return {
        id: str(f, "id", "Id"),
        dataSourceId: str(f, "dataSourceId", "DataSourceId"),
        mappingVersionId: str(f, "mappingVersionId", "MappingVersionId"),
        mappingVersionNumber: Number(g(f, "mappingVersionNumber") ?? 0),
        kind: Number(g(f, "kind") ?? 0),
        severity: Number(g(f, "severity") ?? 0), // 0 = Warning, 1 = Blocking
        schema: str(f, "schemaName", "SchemaName"),
        table: str(f, "tableName", "TableName"),
        column: str(f, "columnName", "ColumnName"),
        detail: str(f, "detail", "Detail"),
        status: toNum(DRIFT_STATUSES, g(f, "status"), 0),
        isBlocking: !!g(f, "isBlocking"),
        firstDetectedAt: g(f, "firstDetectedAtUtc"),
        lastSeenAt: g(f, "lastSeenAtUtc"),
        resolvedAt: g(f, "resolvedAtUtc"),
        acknowledgedBy: g(f, "acknowledgedByUserId") ? str(f, "acknowledgedByUserId") : "",
        acknowledgedAt: g(f, "acknowledgedAtUtc"),
        acknowledgeNote: str(f, "acknowledgeNote", "AcknowledgeNote"),
    };
}

export async function getSyncStatus(dataSourceId) {
    const res = await apiFetch(`/api/SchemaSync/datasource/${seg(dataSourceId)}/status`);
    return res.ok ? { ...res, data: normStatus(res.data) } : res;
}

// A sync walks tables -> columns -> drift on the server, so give it real time.
export async function runSyncNow(dataSourceId) {
    const res = await apiFetch(`/api/SchemaSync/datasource/${seg(dataSourceId)}/run`, { method: "POST", timeoutMs: 120000 });
    if (!res.ok) return res;
    const d = res.data || {};
    return { ...res, data: { run: normRun(g(d, "run")), status: normStatus(g(d, "status") || {}) } };
}

export async function updateSyncSettings(dataSourceId, { syncEnabled, syncIntervalHours }) {
    const res = await apiFetch(`/api/SchemaSync/datasource/${seg(dataSourceId)}/settings`, {
        method: "PUT",
        body: { syncEnabled: !!syncEnabled, syncIntervalHours: syncIntervalHours === "" || syncIntervalHours === null || syncIntervalHours === undefined ? null : Number(syncIntervalHours) },
    });
    return res.ok ? { ...res, data: normSettings(res.data) } : res;
}

export async function getSyncRuns(dataSourceId, take = 20) {
    const res = await apiFetch(`/api/SchemaSync/datasource/${seg(dataSourceId)}/runs?take=${Number(take) || 20}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normRun) } : res;
}

export async function getDrift(dataSourceId, includeResolved = false) {
    const res = await apiFetch(`/api/SchemaSync/datasource/${seg(dataSourceId)}/drift?includeResolved=${!!includeResolved}`);
    if (!res.ok) return res;
    const d = res.data || {};
    return { ...res, data: { openBlocking: Number(g(d, "openBlocking") ?? 0), openWarnings: Number(g(d, "openWarnings") ?? 0), items: asArray(g(d, "items")).map(normFinding) } };
}

export async function acknowledgeDrift(findingId, note) {
    const res = await apiFetch(`/api/SchemaSync/drift/${seg(findingId)}/acknowledge`, { method: "POST", body: { note: note?.trim() || null } });
    return res.ok ? { ...res, data: normFinding(res.data) } : (!res.ok && res.status === 404 ? { ...res, error: "This finding was not found. It may already be resolved." } : res);
}

/* ---------------- Erasure readiness (Step 6) ---------------- */
// ErasureGateIssueSource is sent as a number.
export const ERASURE_ISSUE_SOURCES = [
    { value: 0, key: "SyncFinding", label: "From the last sync" },
    { value: 1, key: "LiveCheck", label: "Live check just now" },
];
export const issueSourceLabel = (v) => ERASURE_ISSUE_SOURCES.find((t) => t.value === toNum(ERASURE_ISSUE_SOURCES, v, -1))?.label ?? "-";

function normIssue(i) {
    const kind = g(i, "kind");
    return {
        source: toNum(ERASURE_ISSUE_SOURCES, g(i, "source"), 0),
        kind: kind === null || kind === undefined ? null : Number(kind),
        schema: str(i, "schemaName", "SchemaName"),
        table: str(i, "tableName", "TableName"),
        column: str(i, "columnName", "ColumnName"),
        detail: str(i, "detail", "Detail"),
    };
}

// Is this source ready for an erasure right now? The server checks the approved mapping version, open blocking drift
// and reads the live column list (metadata only), so give it time.
export async function getErasureReadiness(dataSourceId) {
    const res = await apiFetch(`/api/SchemaSync/datasource/${seg(dataSourceId)}/erasure-readiness`, { timeoutMs: 60000 });
    if (!res.ok) return res.status === 404 ? { ...res, error: "This data source was not found." } : res;
    const d = res.data || {};
    const version = g(d, "approvedVersionNumber");
    return {
        ...res,
        data: {
            sourceName: str(d, "sourceName", "SourceName"),
            approvalRequired: !!g(d, "approvalRequired"),
            ready: !!g(d, "ready"),
            approvedVersionNumber: version === null || version === undefined ? null : Number(version),
            blockedReason: str(d, "blockedReason", "BlockedReason"),
            issues: asArray(g(d, "issues")).map(normIssue),
            notes: asArray(g(d, "notes")).map(String),
            liveCheckRan: !!g(d, "liveCheckRan"),
            checkedAt: g(d, "checkedAtUtc"),
        },
    };
}
