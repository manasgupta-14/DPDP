import { apiFetch as rawFetch, BASE_URL } from "./client.js";
import { clearSession, markSessionExpired, rememberReturnTo } from "../auth/tokenStorage.js";
import { APPROVER_ONLY_MESSAGE, APPROVER_PERMS, requiredPermission } from "./permissionMap.js";
import { asArray } from "../utils/breach.js";

export const DENIED_PREFIX = "Access denied.";
export const isDenied = (error) => typeof error === "string" && error.startsWith(DENIED_PREFIX);
export const deniedMessage = (perm) => `${DENIED_PREFIX} ${perm ? `Your role does not have the "${perm}" permission.` : "Your role does not have permission for this."} Ask an administrator to add it in Roles & permissions.`;

async function apiFetch(path, opts = {}) {
    const res = await rawFetch(path, opts);
    if (res.ok || res.status !== 403) return res;
    const perm = requiredPermission(opts.method || "GET", path);
    return { ...res, denied: true, error: APPROVER_PERMS.includes(perm) ? APPROVER_ONLY_MESSAGE : deniedMessage(perm) };
}

export const DB_TYPES = [
    { value: 0, key: "Internal", label: "Internal (Kavach)", port: null },
    { value: 1, key: "SqlServer", label: "SQL Server", port: 1433 },
    { value: 2, key: "MySql", label: "MySQL", port: 3306 },
    { value: 3, key: "PostgreSql", label: "PostgreSQL", port: 5432 },
];
export const defaultPortOf = (dbType) => DB_TYPES.find((t) => t.value === Number(dbType))?.port ?? null;

export const CONNECTION_MODES = [
    { value: "DirectTls", label: "Direct DB (TLS)", enabled: true },
    { value: "OnPremAgent", label: "On-prem agent", enabled: false },
    { value: "ApiBridge", label: "API Bridge", enabled: true },
];
export const isApiBridge = (mode) => mode === "ApiBridge";
export const ENDPOINT_MAX = 500;
export function endpointProblem(value) {
    const v = String(value || "").trim();
    if (!v) return "";
    if (!/^https:\/\//i.test(v)) return "Endpoint address must start with https://";
    if (v.length > ENDPOINT_MAX) return `Max ${ENDPOINT_MAX} characters.`;
    try {
        const u = new URL(v);
        if (!u.hostname) return "Enter a complete address, for example https://erp.college.edu/kavach.";
    } catch {
        return "Enter a complete address, for example https://erp.college.edu/kavach.";
    }
    return "";
}
export const modeLabel = (v) => CONNECTION_MODES.find((m) => m.value === v)?.label ?? (v || "-");
export const ERASE_ACTIONS = [{ value: 0, label: "Mask" }, { value: 1, label: "Delete" }, { value: 2, label: "Nullify" }];
export const MASK_STRATEGIES = [
    { value: 0, label: "None" },
    { value: 1, label: "Null" },
    { value: 2, label: "Type-safe constant" },
    { value: 3, label: "Row-unique token" },
    { value: 4, label: "Partial mask (keeps last 4 characters)" },
];
export const JOB_TYPES = [
    { value: 0, label: "Erasure", enabled: true },
    { value: 1, label: "Correction", enabled: false },
    { value: 2, label: "DSAR export", enabled: true },
    { value: 3, label: "Retention sweep", enabled: true },
];
export const JOB_TYPE_DSAR = 2;
export const isJobTypeSupported = (v) => JOB_TYPES.find((t) => t.value === Number(v))?.enabled === true;

export const RETRY_POLICY = { maxAttempts: 5, backoff: "30 s, 2 min, 10 min, 1 h, 6 h (+ up to 20% jitter)" };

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
    { value: 9, key: "AwaitingAction", label: "Awaiting action", tone: "warn" },
];
export const STEP_STATUSES = [
    { value: 0, key: "Pending", label: "Pending", tone: "muted" },
    { value: 1, key: "Running", label: "Running", tone: "info" },
    { value: 2, key: "Completed", label: "Completed", tone: "ok" },
    { value: 3, key: "PartiallyCompleted", label: "Partially completed", tone: "warn" },
    { value: 4, key: "Failed", label: "Failed", tone: "bad" },
    { value: 5, key: "Blocked", label: "Blocked", tone: "bad" },
    { value: 6, key: "WaitingForSource", label: "Source system ke jawab ka intezaar", tone: "info" },
    { value: 7, key: "AwaitingAction", label: "Awaiting action", tone: "warn" },
];

const toNum = (table, v, fallback = 0) => {
    if (typeof v === "number") return v;
    const hit = table.find((t) => String(t.key ?? t.label).toLowerCase().replace(/[\s-]/g, "") === String(v ?? "").toLowerCase().replace(/[\s-]/g, ""));
    return hit ? hit.value : fallback;
};
export const labelOf = (table, v) => table.find((t) => t.value === toNum(table, v, -1))?.label ?? (v === null || v === undefined || v === "" ? "-" : String(v));
export const toneOf = (table, v) => table.find((t) => t.value === toNum(table, v, -1))?.tone ?? "muted";

export const HEALTH_TONE = { healthy: "ok", pendingcheck: "warn", unreachable: "bad", unconfigured: "warn", waitingfordata: "info", unsupported: "bad", unknown: "muted" };
export const explainConnectError = (text) => {
    const t = String(text ?? "");
    if (!/not permitted|could not be resolved/i.test(t)) return t;
    if (/not permitted/i.test(t)) return `${t} Kavach server private ya VPN address (10.x, 172.16-31.x, 192.168.x, Tailscale 100.64-127.x, localhost) tak tabhi pahunchta hai jab server setting Connectors:AllowPrivateNetworkTargets = true ho. Ye setting backend config mein hoti hai, yahan se nahi badal sakte.`;
    return `${t} Host ka naam Kavach server se resolve nahi hua. Spelling check kijiye, ya IP address use kijiye.`;
};
const HEALTH_LABEL = { PendingCheck: "Pending check", WaitingForData: "Waiting for data" };
export const healthLabel = (s) => HEALTH_LABEL[s] || s || "Unknown";

const seg = (id) => encodeURIComponent(id);
const pick = (o, ...keys) => {
    for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null) return o[k];
    return null;
};
const str = (o, ...k) => String(pick(o, ...k) ?? "");
const cap = (k) => k.charAt(0).toUpperCase() + k.slice(1);
const g = (o, k) => pick(o, k, cap(k));

const notFound = (res, text) => (!res.ok && res.status === 404 && !res.data?.message && !res.data?.Message ? { ...res, error: text } : res);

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
        host: str(s, "host", "Host"),
        port: g(s, "port"),
        databaseName: str(s, "databaseName", "DatabaseName"),
        discoveryUser: str(s, "discoveryUsername", "DiscoveryUsername"),
        executionUser: str(s, "executionUsername", "ExecutionUsername"),
        trustCert: g(s, "trustServerCertificate") === true,
        apiBridgeEndpointUrl: str(s, "apiBridgeEndpointUrl", "ApiBridgeEndpointUrl"),
        hasApiBridgeSecret: g(s, "hasApiBridgeSecret") === true,
        serverVersion: str(s, "serverVersion", "ServerVersion"),
        lastScanAt: g(s, "lastInventoryScanAtUtc"),
        discoveryCanWrite: typeof g(s, "discoveryLoginCanWrite") === "boolean" ? g(s, "discoveryLoginCanWrite") : null,
    };
}

export async function getDataSources(orgUnitId) {
    const qs = orgUnitId ? `?orgUnitId=${seg(orgUnitId)}` : "";
    const res = await apiFetch(`/api/DataSources${qs}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normSource) } : res;
}

export async function getDataSource(id) {
    const res = await apiFetch(`/api/DataSources/${seg(id)}`);
    return res.ok ? { ...res, data: normSource(res.data) } : notFound(res, "This data source was not found. It may have been deleted.");
}

const login = (username, password) => ({ username: username.trim(), password: password ? password : null });

function sourceBody(f, creating) {
    const body = {
        orgUnitId: f.orgUnitId || null,
        sourceName: f.name.trim(),
        connectionMode: f.mode,
    };
    if (creating) body.dbType = Number(f.dbType);
    if (isApiBridge(f.mode)) {
        body.apiBridgeEndpointUrl = (f.endpoint || "").trim() || null;
        return body;
    }
    if (Number(f.dbType) === 0) return body;

    body.host = f.host.trim();
    body.port = Number(f.port);
    body.databaseName = f.databaseName.trim();
    body.trustServerCertificate = !!f.trust;
    body.discovery = login(f.discUser, f.discPass);
    if (!creating && f.removeExecution) {
        body.removeExecution = true;
    } else if (f.writeOpen && f.execUser.trim()) {
        body.execution = login(f.execUser, f.execPass);
    }
    return body;
}

function normFoundDb(d) {
    if (typeof d === "string") return { name: d, added: false, addedAs: "" };
    const addedAs = str(d, "alreadyAddedAs", "AlreadyAddedAs");
    return {
        name: str(d, "databaseName", "DatabaseName", "name"),
        added: g(d, "alreadyAdded") === true || !!addedAs,
        addedAs,
    };
}

export async function discoverDatabases(f) {
    const body = f.fromDataSourceId
        ? { dbType: Number(f.dbType), fromDataSourceId: f.fromDataSourceId }
        : {
            dbType: Number(f.dbType),
            host: f.host.trim(),
            port: Number(f.port),
            trustServerCertificate: !!f.trust,
            discovery: login(f.discUser, f.discPass),
        };
    const res = await apiFetch("/api/DataSources/discover-databases", { method: "POST", body, timeoutMs: 60000 });
    if (!res.ok) return res;
    const list = Array.isArray(res.data) ? res.data : asArray(g(res.data || {}, "databases"));
    return { ...res, data: list.map(normFoundDb).filter((d) => d.name) };
}

export async function bulkCreateDataSources(f) {
    const databases = f.databases.map((d) => {
        const row = { databaseName: d.databaseName };
        if (d.sourceName && d.sourceName.trim()) row.sourceName = d.sourceName.trim();
        if (d.orgUnitId) row.orgUnitId = d.orgUnitId;
        return row;
    });
    const body = f.fromDataSourceId
        ? { dbType: Number(f.dbType), fromDataSourceId: f.fromDataSourceId, orgUnitId: f.orgUnitId || null, databases }
        : {
            dbType: Number(f.dbType),
            host: f.host.trim(),
            port: Number(f.port),
            trustServerCertificate: !!f.trust,
            discovery: login(f.discUser, f.discPass),
            orgUnitId: f.orgUnitId || null,
            databases,
        };
    if (!f.fromDataSourceId && f.writeOpen && f.execUser.trim()) body.execution = login(f.execUser, f.execPass);
    const res = await apiFetch("/api/DataSources/bulk", { method: "POST", body, timeoutMs: 120000 });
    if (!res.ok) return res;
    const d = res.data || {};
    const results = asArray(g(d, "results")).map((r) => ({
        databaseName: str(r, "databaseName", "DatabaseName"),
        success: g(r, "success") === true,
        dataSourceId: g(r, "dataSourceId") ? str(r, "dataSourceId") : "",
        sourceName: str(r, "sourceName", "SourceName"),
        error: str(r, "error", "Error"),
    }));
    return {
        ...res,
        data: {
            created: Number(g(d, "created") ?? results.filter((r) => r.success).length),
            failed: Number(g(d, "failed") ?? results.filter((r) => !r.success).length),
            results,
        },
    };
}

export async function generateApiBridgeSecret(id) {
    const res = await apiFetch(`/api/DataSources/${seg(id)}/api-bridge/secret`, { method: "POST" });
    if (!res.ok) return notFound(res, "This data source was not found. It may have been deleted.");
    const d = res.data || {};
    return { ...res, data: { dataSourceId: str(d, "dataSourceId", "DataSourceId"), signingSecret: str(d, "signingSecret", "SigningSecret"), note: str(d, "note", "Note") } };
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
    const res = await apiFetch(`/api/DataSources/${seg(id)}/test-connection`, { method: "POST", timeoutMs: 45000 });
    if (!res.ok) return res;
    const d = res.data || {};
    return {
        ...res,
        data: {
            healthy: !!g(d, "isHealthy"),
            status: str(d, "status", "Status"),
            message: str(d, "message", "Message"),
            checkedAt: g(d, "checkedAtUtc"),
            serverVersion: str(d, "serverVersion", "ServerVersion"),
            discoveryCanWrite: typeof g(d, "discoveryLoginCanWrite") === "boolean" ? g(d, "discoveryLoginCanWrite") : null,
            executionHealthy: typeof g(d, "executionHealthy") === "boolean" ? g(d, "executionHealthy") : null,
            warning: str(d, "warning", "Warning"),
        },
    };
}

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

export const DISCOVERY_OUTCOMES = [
    { value: 0, key: "AlreadyLinked", label: "Already linked", tone: "ok" },
    { value: 1, key: "UniqueMatch", label: "One match found", tone: "info" },
    { value: 2, key: "AmbiguousMatch", label: "Several matches", tone: "warn" },
    { value: 3, key: "NoMatch", label: "No match", tone: "muted" },
    { value: 4, key: "NothingToSearch", label: "Nothing to search with", tone: "muted" },
    { value: 5, key: "Unavailable", label: "Source not readable", tone: "bad" },
];

function normCandidate(c) {
    return {
        maskedKey: str(c, "maskedKey", "MaskedKey"),
        token: str(c, "candidateToken", "CandidateToken"),
        matchedIn: asArray(g(c, "matchedIn")).map(String),
        linkedToAnother: !!g(c, "linkedToAnotherPrincipal"),
    };
}

function normDiscoverySource(s) {
    return {
        dataSourceId: str(s, "dataSourceId", "DataSourceId"),
        sourceName: str(s, "sourceName", "SourceName"),
        outcome: toNum(DISCOVERY_OUTCOMES, g(s, "outcome"), 5),
        existingMaskedKey: str(s, "existingMaskedKey", "ExistingMaskedKey"),
        candidates: asArray(g(s, "candidates")).map(normCandidate),
        notes: asArray(g(s, "notes")).map(String),
    };
}

export async function discoverIdentity(principalId, dataSourceId) {
    const qs = dataSourceId ? `?dataSourceId=${seg(dataSourceId)}` : "";
    const res = await apiFetch(`/api/IdentityLinking/principal/${seg(principalId)}/discover${qs}`, { method: "POST", timeoutMs: 90000 });
    if (!res.ok) return notFound(res, "This data principal or data source was not found.");
    const d = res.data || {};
    return { ...res, data: { checkedAt: g(d, "checkedAtUtc"), sources: asArray(g(d, "sources")).map(normDiscoverySource) } };
}

export async function confirmIdentityLink(candidateToken) {
    const res = await apiFetch("/api/IdentityLinking/confirm", { method: "POST", body: { candidateToken } });
    return res.ok ? { ...res, data: normIdentity(res.data) } : res;
}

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
        requestedBy: g(j, "requestedByUserId") ? str(j, "requestedByUserId") : "",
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

// One page of jobs, newest first. search: a job or person id, or the person's reference / name.
export async function getComplianceJobsPage(status, { page = 1, pageSize = 20, search = "" } = {}) {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (!(status === undefined || status === "" || status === null)) params.set("status", String(Number(status)));
    if (search && search.trim()) params.set("search", search.trim());
    const res = await apiFetch(`/api/ComplianceJobs?${params}`);
    if (!res.ok) return res;
    const d = res.data || {};
    return { ...res, data: { rows: asArray(d.items).map(normJob), total: Number(d.totalCount) || 0 } };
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

export async function retryJob(id) {
    const res = await apiFetch(`/api/ComplianceJobs/${seg(id)}/retry`, { method: "POST" });
    return res.ok ? { ...res, data: normJob(res.data) } : notFound(res, "This job was not found.");
}

export async function runDueJobs(batchSize = 10) {
    const res = await apiFetch(`/api/ComplianceJobs/run-due?batchSize=${Number(batchSize) || 10}`, { method: "POST", timeoutMs: 60000 });
    return res.ok ? { ...res, data: { processed: Number(g(res.data || {}, "processedCount") ?? 0) } } : res;
}

export const JOB_FILES = {
    dsar: { path: "dsar-export", accept: "application/zip", fallback: "DSAR_export.zip" },
    certificate: { path: "certificate", accept: "application/pdf", fallback: "Erasure_certificate.pdf" },
};

export async function downloadJobFile(jobId, kind) {
    const spec = JOB_FILES[kind];
    const path = `/api/ComplianceJobs/${seg(jobId)}/${spec.path}`;
    let res;
    try {
        res = await fetch(`${BASE_URL}${path}`, { credentials: "include", headers: { Accept: spec.accept }, cache: "no-store" });
    } catch {
        return { ok: false, error: "Cannot reach the server. Check your connection and try again." };
    }
    if (!res.ok) {
        if (res.status === 401) {
            clearSession();
            markSessionExpired();
            const { pathname, search, hash } = window.location;
            if (/^\/(dashboard|dpo|user)(\/|$)/.test(pathname)) rememberReturnTo(`${pathname}${search}${hash}`);
            window.location.assign("/login?expired=1");
            return { ok: false, error: "Your session has expired. Please sign in again." };
        }
        if (res.status === 403) {
            const perm = requiredPermission("GET", path);
            return { ok: false, denied: true, error: APPROVER_PERMS.includes(perm) ? APPROVER_ONLY_MESSAGE : deniedMessage(perm) };
        }
        let message = res.status === 404 ? "This job was not found." : "The file could not be downloaded.";
        try {
            const data = await res.json();
            const m = data?.message ?? data?.Message;
            if (m) message = m;
        } catch {
        }
        return { ok: false, error: message };
    }
    const blob = await res.blob();
    const disposition = res.headers.get("Content-Disposition") || "";
    const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
    const fileName = match ? decodeURIComponent(match[1]) : spec.fallback;
    let hash = res.headers.get("X-Content-Hash") || "";
    if (!hash) {
        try {
            const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
            hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
        } catch {
            hash = "";
        }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, fileName, hash, size: blob.size };
}
