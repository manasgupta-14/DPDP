import { apiFetch as rawFetch } from "./client.js";
import { requiredPermission } from "./permissionMap.js";
import { asArray } from "../utils/breach.js";

// Connector permissions (R1). A 403 from any connector endpoint is turned into an "Access denied" error that
// names the permission the endpoint needs, so every tab can show one clean Access Denied state.
export const DENIED_PREFIX = "Access denied.";
export const isDenied = (error) => typeof error === "string" && error.startsWith(DENIED_PREFIX);
export const deniedMessage = (perm) => `${DENIED_PREFIX} ${perm ? `Your role does not have the "${perm}" permission.` : "Your role does not have permission for this."} Ask an administrator to add it in Roles & permissions.`;

async function apiFetch(path, opts = {}) {
    const res = await rawFetch(path, opts);
    if (res.ok || res.status !== 403) return res;
    const perm = requiredPermission(opts.method || "GET", path);
    return { ...res, denied: true, error: deniedMessage(perm) };
}

// Backend enums are sent as NUMBERS (no JsonStringEnumConverter in Program.cs), and the
// request bodies must also carry numbers. Each table maps number -> label. Strings are accepted on read too.
export const DB_TYPES = [{ value: 0, label: "Internal" }, { value: 1, label: "SQL Server" }];
export const ERASE_ACTIONS = [{ value: 0, label: "Mask" }, { value: 1, label: "Delete" }, { value: 2, label: "Nullify" }];
export const MASK_STRATEGIES = [
    { value: 0, label: "None" },
    { value: 1, label: "Null" },
    { value: 2, label: "Type-safe constant" },
    { value: 3, label: "Row-unique token" },
    { value: 4, label: "Partial mask (keeps last 4 characters)" },
];
// R2: the backend only accepts Erasure and RetentionSweep. Correction / DsarExport answer 400 on create,
// and an old job of those types is marked Failed by the worker, so the form shows them as "not available yet".
export const JOB_TYPES = [
    { value: 0, label: "Erasure", enabled: true },
    { value: 1, label: "Correction", enabled: false },
    { value: 2, label: "DSAR export", enabled: false },
    { value: 3, label: "Retention sweep", enabled: true },
];
export const isJobTypeSupported = (v) => JOB_TYPES.find((t) => t.value === Number(v))?.enabled === true;

// R2: retry policy shown to the admin (mirrors ComplianceJobService)
export const RETRY_POLICY = { maxAttempts: 5, backoff: "30 s, 2 min, 10 min, 1 h, 6 h (+ up to 20% jitter)" };

// R3: a step error that starts with "[permanent]" will never be retried by the worker. The admin has to fix the
// configuration / schema / permission and press Retry on the job.
export function parseStepError(text) {
    const raw = String(text ?? "").trim();
    if (!raw) return { permanent: false, message: "" };
    const m = /^\[permanent\]\s*/i.exec(raw);
    return m ? { permanent: true, message: raw.slice(m[0].length) } : { permanent: false, message: raw };
}
export const JOB_STATUSES = [
    { value: 0, key: "PendingDryRun", label: "Pending dry run", tone: "muted" },
    { value: 1, key: "AwaitingApproval", label: "Awaiting approval", tone: "warn" },
    { value: 2, key: "Queued", label: "Queued", tone: "info" },
    { value: 3, key: "Running", label: "Running", tone: "info" },
    { value: 4, key: "PartiallyCompleted", label: "Partially completed", tone: "warn" },
    { value: 5, key: "Completed", label: "Completed", tone: "ok" },
    { value: 6, key: "Failed", label: "Failed", tone: "bad" },
    { value: 7, key: "Blocked", label: "Blocked", tone: "bad" },
    { value: 8, key: "Cancelled", label: "Cancelled", tone: "muted" },
];
export const STEP_STATUSES = [
    { value: 0, key: "Pending", label: "Pending", tone: "muted" },
    { value: 1, key: "Running", label: "Running", tone: "info" },
    { value: 2, key: "Completed", label: "Completed", tone: "ok" },
    { value: 3, key: "PartiallyCompleted", label: "Partially completed", tone: "warn" },
    { value: 4, key: "Failed", label: "Failed", tone: "bad" },
    { value: 5, key: "Blocked", label: "Blocked", tone: "bad" },
];

// number or name -> number
const toNum = (table, v, fallback = 0) => {
    if (typeof v === "number") return v;
    const hit = table.find((t) => String(t.key ?? t.label).toLowerCase().replace(/[\s-]/g, "") === String(v ?? "").toLowerCase().replace(/[\s-]/g, ""));
    return hit ? hit.value : fallback;
};
export const labelOf = (table, v) => table.find((t) => t.value === toNum(table, v, -1))?.label ?? (v === null || v === undefined || v === "" ? "-" : String(v));
export const toneOf = (table, v) => table.find((t) => t.value === toNum(table, v, -1))?.tone ?? "muted";

export const HEALTH_TONE = { healthy: "ok", pendingcheck: "warn", unreachable: "bad", unknown: "muted" };
export const healthLabel = (s) => (s === "PendingCheck" ? "Pending check" : s || "Unknown");

const seg = (id) => encodeURIComponent(id);
const pick = (o, ...keys) => {
    for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null) return o[k];
    return null;
};
const str = (o, ...k) => String(pick(o, ...k) ?? "");
const cap = (k) => k.charAt(0).toUpperCase() + k.slice(1);
const g = (o, k) => pick(o, k, cap(k));

// The backend answers 404 with an EMPTY body for GetById / Update / Delete / Release etc.
const notFound = (res, text) => (!res.ok && res.status === 404 && !res.data?.message && !res.data?.Message ? { ...res, error: text } : res);

/* ---------------- Data sources ---------------- */
function normSource(s) {
    return {
        id: str(s, "id", "Id"),
        orgUnitId: g(s, "orgUnitId") ? str(s, "orgUnitId") : "",
        name: str(s, "sourceName", "SourceName"),
        dbType: toNum(DB_TYPES, g(s, "dbType"), 1),
        mode: str(s, "connectionMode", "ConnectionMode") || "DirectTls",
        hasDiscovery: !!g(s, "hasDiscoveryConnection"),
        hasExecution: !!g(s, "hasExecutionConnection"),
        health: str(s, "lastHealthStatus", "LastHealthStatus") || "Unknown",
        checkedAt: g(s, "lastCheckedAtUtc"),
        createdAt: g(s, "createdAtUtc"),
    };
}

export async function getDataSources(orgUnitId) {
    const qs = orgUnitId ? `?orgUnitId=${seg(orgUnitId)}` : "";
    const res = await apiFetch(`/api/DataSources${qs}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normSource) } : res;
}

// GET /api/DataSources/{id}: one source, fresh from the server (used when the Edit form opens).
export async function getDataSource(id) {
    const res = await apiFetch(`/api/DataSources/${seg(id)}`);
    return res.ok ? { ...res, data: normSource(res.data) } : notFound(res, "This data source was not found. It may have been deleted.");
}

function sourceBody(f, creating) {
    // Connection strings are write-only. On edit an empty box means "keep the stored one", so it is sent as null.
    const body = {
        orgUnitId: f.orgUnitId || null,
        sourceName: f.name.trim(),
        connectionMode: f.mode,
        discoveryConnectionString: f.discovery.trim() || null,
        executionConnectionString: f.execution.trim() || null,
    };
    if (creating) body.dbType = Number(f.dbType);
    return body;
}

export async function createDataSource(f) {
    const res = await apiFetch("/api/DataSources", { method: "POST", body: sourceBody(f, true) });
    return res.ok ? { ...res, data: normSource(res.data) } : res;
}

export async function updateDataSource(id, f) {
    const res = await apiFetch(`/api/DataSources/${seg(id)}`, { method: "PUT", body: sourceBody(f, false) });
    return res.ok ? { ...res, data: normSource(res.data) } : notFound(res, "This data source was not found. It may have been deleted.");
}

export async function deleteDataSource(id) {
    const res = await apiFetch(`/api/DataSources/${seg(id)}`, { method: "DELETE" });
    return notFound(res, "This data source was not found. It may already be deleted.");
}

export async function testDataSource(id) {
    const res = await apiFetch(`/api/DataSources/${seg(id)}/test-connection`, { method: "POST" });
    if (!res.ok) return res;
    const d = res.data || {};
    return { ...res, data: { healthy: !!g(d, "isHealthy"), status: str(d, "status", "Status"), message: str(d, "message", "Message"), checkedAt: g(d, "checkedAtUtc") } };
}

/* ---------------- Schema & field mappings ---------------- */
function normColumn(c) {
    return {
        schema: str(c, "schemaName", "SchemaName"),
        table: str(c, "tableName", "TableName"),
        column: str(c, "columnName", "ColumnName"),
        sqlType: str(c, "sqlDataType", "SqlDataType"),
        nullable: !!g(c, "isNullable"),
        mapped: !!g(c, "alreadyMapped"),
        mappingId: g(c, "existingMappingId") ? str(c, "existingMappingId") : "",
    };
}

export async function discoverColumns(dataSourceId, { schema = "", table = "" } = {}) {
    const qs = new URLSearchParams();
    if (schema.trim()) qs.set("schema", schema.trim());
    if (table.trim()) qs.set("table", table.trim());
    const q = qs.toString();
    const res = await apiFetch(`/api/SchemaFieldMappings/discover/${seg(dataSourceId)}${q ? `?${q}` : ""}`, { timeoutMs: 45000 });
    // Backend note: this one endpoint is guarded by "SchemaFieldMapping.Manage", which is not among the 7 seeded permissions.
    if (res.denied) return { ...res, error: `${DENIED_PREFIX} The server guards column discovery with a "SchemaFieldMapping.Manage" permission that does not exist in the permission list, so no role can be granted it yet. This is a backend setting; you can still add mappings with "Map manually".` };
    return res.ok ? { ...res, data: asArray(res.data).map(normColumn) } : res;
}

function normMapping(m) {
    return {
        id: str(m, "id", "Id"),
        dataSourceId: str(m, "dataSourceId", "DataSourceId"),
        inventoryId: g(m, "dataInventoryId") ? str(m, "dataInventoryId") : "",
        schema: str(m, "schemaName", "SchemaName"),
        table: str(m, "tableName", "TableName"),
        column: str(m, "columnName", "ColumnName"),
        dataType: str(m, "dataType", "DataType"),
        lookupKey: str(m, "lookupKeyColumn", "LookupKeyColumn"),
        action: toNum(ERASE_ACTIONS, g(m, "actionOnErase"), 0),
        mask: toNum(MASK_STRATEGIES, g(m, "maskStrategy"), 0),
        basis: str(m, "statutoryRetentionBasis", "StatutoryRetentionBasis"),
        exempt: !!g(m, "isExemptFromErasure"),
        active: g(m, "isActive") !== false,
        createdAt: g(m, "createdAtUtc"),
    };
}

export async function getMappingsByDataSource(dataSourceId, includeInactive = false) {
    const res = await apiFetch(`/api/SchemaFieldMappings/by-datasource/${seg(dataSourceId)}?includeInactive=${includeInactive}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normMapping) } : res;
}

export async function getMappingsByInventory(inventoryId) {
    const res = await apiFetch(`/api/SchemaFieldMappings/by-inventory/${seg(inventoryId)}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normMapping) } : res;
}

// GET /api/SchemaFieldMappings/{id}: one mapping, fresh from the server (used when the Edit form opens).
export async function getMapping(id) {
    const res = await apiFetch(`/api/SchemaFieldMappings/${seg(id)}`);
    return res.ok ? { ...res, data: normMapping(res.data) } : notFound(res, "This mapping was not found. It may have been removed.");
}

function mappingBody(f) {
    const body = {
        dataInventoryId: f.inventoryId || null,
        schemaName: f.schema.trim() || "dbo",
        tableName: f.table.trim(),
        columnName: f.column.trim(),
        dataType: f.dataType?.trim() || null,
        lookupKeyColumn: f.lookupKey.trim(),
        actionOnErase: Number(f.action),
        maskStrategy: Number(f.mask),
        statutoryRetentionBasis: f.basis.trim() || null,
        isExemptFromErasure: !!f.exempt,
    };
    return body;
}

export async function createMapping(dataSourceId, f) {
    const res = await apiFetch("/api/SchemaFieldMappings", { method: "POST", body: { dataSourceId, ...mappingBody(f) } });
    return res.ok ? { ...res, data: normMapping(res.data) } : res;
}

export async function updateMapping(id, f) {
    const res = await apiFetch(`/api/SchemaFieldMappings/${seg(id)}`, { method: "PUT", body: { ...mappingBody(f), isActive: f.active !== false } });
    return res.ok ? { ...res, data: normMapping(res.data) } : notFound(res, "This mapping was not found. It may have been removed.");
}

export async function deactivateMapping(id) {
    const res = await apiFetch(`/api/SchemaFieldMappings/${seg(id)}`, { method: "DELETE" });
    return notFound(res, "This mapping was not found. It may already be removed.");
}

/* ---------------- Principal identity maps ---------------- */
function normIdentity(m) {
    return {
        id: str(m, "id", "Id"),
        dataPrincipalId: str(m, "dataPrincipalId", "DataPrincipalId"),
        dataSourceId: str(m, "dataSourceId", "DataSourceId"),
        dataSourceName: str(m, "dataSourceName", "DataSourceName"),
        hmac: str(m, "externalKeyHmacHash", "ExternalKeyHmacHash"),
        masked: str(m, "maskedExternalKey", "MaskedExternalKey"),
        createdAt: g(m, "createdAtUtc"),
    };
}

export async function getIdentityMapsByPrincipal(principalId) {
    const res = await apiFetch(`/api/PrincipalIdentityMaps/by-principal/${seg(principalId)}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normIdentity) } : res;
}

export async function linkIdentity({ dataPrincipalId, dataSourceId, externalKey }) {
    const res = await apiFetch("/api/PrincipalIdentityMaps", { method: "POST", body: { dataPrincipalId, dataSourceId, externalKey: externalKey.trim() } });
    return res.ok ? { ...res, data: normIdentity(res.data) } : res;
}

export async function resolveIdentity(dataSourceId, externalKey) {
    const res = await apiFetch(`/api/PrincipalIdentityMaps/resolve/${seg(dataSourceId)}?externalKey=${encodeURIComponent(externalKey.trim())}`);
    if (res.ok) {
        const d = res.data || {};
        return { ...res, data: { mapId: str(d, "mapId", "MapId"), dataPrincipalId: str(d, "dataPrincipalId", "DataPrincipalId"), dataSourceId: str(d, "dataSourceId", "DataSourceId"), hmac: str(d, "externalKeyHmacHash", "ExternalKeyHmacHash") } };
    }
    return notFound(res, "No data principal is linked to that key in this data source.");
}

export async function unlinkIdentity(id) {
    const res = await apiFetch(`/api/PrincipalIdentityMaps/${seg(id)}`, { method: "DELETE" });
    return notFound(res, "This link was not found. It may already be removed.");
}

/* ---------------- Legal holds ---------------- */
function normHold(h) {
    return {
        id: str(h, "id", "Id"),
        dataPrincipalId: str(h, "dataPrincipalId", "DataPrincipalId"),
        dataSourceId: g(h, "dataSourceId") ? str(h, "dataSourceId") : "",
        reason: str(h, "reason", "Reason"),
        caseRef: str(h, "caseReference", "CaseReference"),
        placedAt: g(h, "placedAtUtc"),
        releasedAt: g(h, "releasedAtUtc"),
        active: g(h, "isActive") !== false,
    };
}

export async function getLegalHolds(activeOnly = true) {
    const res = await apiFetch(`/api/LegalHolds?activeOnly=${activeOnly}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normHold) } : res;
}

export async function getLegalHoldsByPrincipal(principalId) {
    const res = await apiFetch(`/api/LegalHolds/by-principal/${seg(principalId)}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normHold) } : res;
}

export async function placeLegalHold({ dataPrincipalId, dataSourceId, reason, caseRef }) {
    const res = await apiFetch("/api/LegalHolds", {
        method: "POST",
        body: { dataPrincipalId, dataSourceId: dataSourceId || null, reason: reason.trim(), caseReference: caseRef.trim() || null },
    });
    return res.ok ? { ...res, data: normHold(res.data) } : res;
}

export async function releaseLegalHold(id) {
    const res = await apiFetch(`/api/LegalHolds/${seg(id)}/release`, { method: "POST" });
    return res.ok ? { ...res, data: normHold(res.data) } : notFound(res, "This legal hold was not found.");
}

/* ---------------- Compliance jobs ---------------- */
function normStep(s) {
    return {
        id: str(s, "id", "Id"),
        dataSourceId: str(s, "dataSourceId", "DataSourceId"),
        dataSourceName: str(s, "dataSourceName", "DataSourceName"),
        status: toNum(STEP_STATUSES, g(s, "status"), 0),
        estimated: Number(g(s, "estimatedRows") ?? 0),
        matched: Number(g(s, "matchedRows") ?? 0),
        affected: Number(g(s, "affectedRows") ?? 0),
        verifiedZero: !!g(s, "verifiedZeroAfter"),
        error: str(s, "errorSanitized", "ErrorSanitized"),
        retries: Number(g(s, "retryCount") ?? 0),
        lastAttemptAt: g(s, "lastAttemptAtUtc"),
        completedAt: g(s, "completedAtUtc"),
    };
}

// DryRunSummaryJson is a JSON string whose shape the backend decides. Parse defensively and show raw text if unknown.
export function parseDryRun(text) {
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch {
        return { raw: text };
    }
}

function normJob(j) {
    return {
        id: str(j, "id", "Id"),
        dataPrincipalId: g(j, "dataPrincipalId") ? str(j, "dataPrincipalId") : "",
        sourceRequestId: g(j, "sourceRequestId") ? str(j, "sourceRequestId") : "",
        type: toNum(JOB_TYPES, g(j, "jobType"), 0),
        status: toNum(JOB_STATUSES, g(j, "status"), 0),
        dryRun: str(j, "dryRunSummaryJson", "DryRunSummaryJson"),
        approvedBy: g(j, "approvedByUserId") ? str(j, "approvedByUserId") : "",
        approvedAt: g(j, "approvedAtUtc"),
        correlationId: str(j, "correlationId", "CorrelationId"),
        idempotencyKey: str(j, "idempotencyKey", "IdempotencyKey"),
        createdAt: g(j, "createdAtUtc"),
        completedAt: g(j, "completedAtUtc"),
        steps: asArray(g(j, "steps")).map(normStep),
    };
}

export async function getComplianceJobs(status) {
    const qs = status === undefined || status === "" || status === null ? "" : `?status=${Number(status)}`;
    const res = await apiFetch(`/api/ComplianceJobs${qs}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normJob) } : res;
}

export async function getComplianceJob(id) {
    const res = await apiFetch(`/api/ComplianceJobs/${seg(id)}`);
    return res.ok ? { ...res, data: normJob(res.data) } : notFound(res, "This job was not found.");
}

export const newIdempotencyKey = () => `ui-${(globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`)}`;

export async function dryRunJob({ dataPrincipalId, sourceRequestId, jobType, idempotencyKey, targetDataSourceIds }) {
    const res = await apiFetch("/api/ComplianceJobs/dry-run", {
        method: "POST",
        timeoutMs: 60000,
        body: {
            dataPrincipalId: dataPrincipalId || null,
            sourceRequestId: sourceRequestId || null,
            jobType: Number(jobType),
            idempotencyKey,
            correlationId: null,
            targetDataSourceIds: targetDataSourceIds?.length ? targetDataSourceIds : null,
        },
    });
    return res.ok ? { ...res, data: normJob(res.data) } : res;
}

export async function approveJob(id) {
    const res = await apiFetch(`/api/ComplianceJobs/${seg(id)}/approve`, { method: "POST" });
    return res.ok ? { ...res, data: normJob(res.data) } : notFound(res, "This job was not found.");
}

export async function cancelJob(id) {
    const res = await apiFetch(`/api/ComplianceJobs/${seg(id)}/cancel`, { method: "POST" });
    return res.ok ? { ...res, data: normJob(res.data) } : notFound(res, "This job was not found.");
}

// R2: PartiallyCompleted / Failed jobs never restart by themselves. 409 = the job is not in a retryable state.
export async function retryJob(id) {
    const res = await apiFetch(`/api/ComplianceJobs/${seg(id)}/retry`, { method: "POST" });
    return res.ok ? { ...res, data: normJob(res.data) } : notFound(res, "This job was not found.");
}

export async function runDueJobs(batchSize = 10) {
    const res = await apiFetch(`/api/ComplianceJobs/run-due?batchSize=${Number(batchSize) || 10}`, { method: "POST", timeoutMs: 60000 });
    return res.ok ? { ...res, data: { processed: Number(g(res.data || {}, "processedCount") ?? 0) } } : res;
}
