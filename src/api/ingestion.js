import { apiFetch } from "./client.js";

// Backend: IngestionController (/api/ingestion/...). The server sends camelCase; both spellings are read to be safe.
const pick = (o, ...keys) => {
    for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null) return o[k];
    return null;
};
const str = (o, ...k) => String(pick(o, ...k) ?? "");
const num = (o, ...k) => {
    const v = Number(pick(o, ...k));
    return Number.isFinite(v) ? v : 0;
};
const seg = (id) => encodeURIComponent(id);
const asList = (d) => (Array.isArray(d) ? d : Array.isArray(d?.$values) ? d.$values : Array.isArray(d?.items) ? d.items : []);

export function normalizeJob(j) {
    return {
        id: str(j, "jobId", "JobId"),
        orgUnitId: str(j, "orgUnitId", "OrgUnitId"),
        sourceSystem: str(j, "sourceSystem", "SourceSystem"),
        channel: str(j, "channel", "Channel"),
        dataSourceId: str(j, "dataSourceId", "DataSourceId"),
        sourceDetail: str(j, "sourceDetail", "SourceDetail"),
        received: num(j, "totalReceived", "TotalReceived"),
        inserted: num(j, "totalInserted", "TotalInserted"),
        updated: num(j, "totalUpdated", "TotalUpdated"),
        failed: num(j, "totalFailed", "TotalFailed"),
        allReceived: pick(j, "allChunksReceived", "AllChunksReceived") === true,
        checkpoint: str(j, "checkpoint", "Checkpoint"),
        status: str(j, "status", "Status"),
        createdAt: pick(j, "createdAtUtc", "CreatedAtUtc"),
        completedAt: pick(j, "completedAtUtc", "CompletedAtUtc"),
        error: str(j, "errorMessage", "ErrorMessage"),
    };
}

function normalizeCredential(c) {
    return {
        id: str(c, "id", "Id"),
        name: str(c, "name", "Name"),
        providerKey: str(c, "providerKey", "ProviderKey"),
        dataSourceId: str(c, "dataSourceId", "DataSourceId"),
        dataSourceName: str(c, "dataSourceName", "DataSourceName"),
        orgUnitId: str(c, "orgUnitId", "OrgUnitId"),
        isActive: pick(c, "isActive", "IsActive") !== false,
        expiresAt: pick(c, "expiresAtUtc", "ExpiresAtUtc"),
        createdAt: pick(c, "createdAtUtc", "CreatedAtUtc"),
        lastUsedAt: pick(c, "lastUsedAtUtc", "LastUsedAtUtc"),
    };
}

// GET /api/ingestion/status -> is the pipeline ready, and how many chunks wait in memory.
export async function getIngestionStatus() {
    const res = await apiFetch("/api/ingestion/status");
    if (!res.ok) return res;
    const d = res.data;
    return {
        ...res,
        data: {
            ready: pick(d, "ready", "Ready") === true,
            reason: str(d, "reason", "Reason"),
            bufferedChunks: num(d, "bufferedChunks", "BufferedChunks"),
            chunkSize: num(d, "chunkSize", "ChunkSize"),
            channelCapacity: num(d, "channelCapacity", "ChannelCapacity"),
        },
    };
}

export async function getIngestionJobs(take = 50) {
    const res = await apiFetch(`/api/ingestion/jobs?take=${take}`);
    return res.ok ? { ...res, data: asList(res.data).map(normalizeJob) } : res;
}

export async function getIngestionJob(id) {
    const res = await apiFetch(`/api/ingestion/jobs/${seg(id)}`);
    return res.ok ? { ...res, data: normalizeJob(res.data) } : res;
}

export async function getIngestionFailures(id, { page = 1, pageSize = 50 } = {}) {
    const res = await apiFetch(`/api/ingestion/jobs/${seg(id)}/failures?page=${page}&pageSize=${pageSize}`);
    if (!res.ok) return res;
    const rows = asList(pick(res.data, "rows", "Rows")).map((r) => ({
        id: str(r, "tempId", "TempId"),
        sourceId: str(r, "externalReferenceId", "ExternalReferenceId"),
        email: str(r, "maskedEmail", "MaskedEmail"),
        reason: str(r, "errorMessage", "ErrorMessage"),
    }));
    return { ...res, data: { rows, totalFailed: num(res.data, "totalFailed", "TotalFailed") } };
}

// The server sends { Error } (or { Message }) on 409 and 503.
const serverText = (d) => {
    if (!d || typeof d !== "object" || Array.isArray(d)) return "";
    for (const k of ["error", "Error", "message", "Message"]) if (typeof d[k] === "string" && d[k].trim()) return d[k].trim();
    return "";
};

// POST /api/ingestion/direct-db/start
//   202 -> the new job
//   409 -> the server's own sentence (mapping not approved / several tables, pick one / a load is already running)
//   503 -> the pipeline is not ready yet
export async function startDirectDbIngestion({ dataSourceId, schemaName, tableName, orgUnitId }) {
    const res = await apiFetch("/api/ingestion/direct-db/start", {
        method: "POST",
        timeoutMs: 60000,
        body: {
            dataSourceId,
            schemaName: schemaName?.trim() || null,
            tableName: tableName?.trim() || null,
            orgUnitId: orgUnitId || null,
        },
    });
    if (res.ok) return { ...res, data: normalizeJob(res.data) };
    if (res.status === 503) return { ...res, error: "Loading is not ready yet. Please try again in a moment." };
    if (res.status === 409) return { ...res, error: serverText(res.data) || "This load cannot start right now. Check the mapping and that no other load is running for this data source." };
    return res;
}

export async function getProviderCredentials() {
    const res = await apiFetch("/api/ingestion/provider-credentials");
    return res.ok ? { ...res, data: asList(res.data).map(normalizeCredential) } : res;
}

// The signing secret is in this answer only once. The server cannot show it again.
export async function createProviderCredential({ dataSourceId, name, orgUnitId, expiresInDays }) {
    const res = await apiFetch("/api/ingestion/provider-credentials", {
        method: "POST",
        body: { dataSourceId, name: name.trim(), orgUnitId: orgUnitId || null, expiresInDays: expiresInDays || null },
    });
    if (!res.ok) return res;
    return {
        ...res,
        data: {
            ...normalizeCredential(res.data),
            providerKey: str(res.data, "providerKey", "ProviderKey"),
            signingSecret: str(res.data, "signingSecret", "SigningSecret"),
        },
    };
}

export function revokeProviderCredential(id) {
    return apiFetch(`/api/ingestion/provider-credentials/${seg(id)}`, { method: "DELETE" });
}
