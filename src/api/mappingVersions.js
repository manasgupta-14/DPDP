import { apiFetch as rawFetch } from "./client.js";
import { APPROVER_ONLY_MESSAGE, APPROVER_PERMS, requiredPermission } from "./permissionMap.js";
import { asArray } from "../utils/breach.js";

// Backend: MappingVersionsController (/api/MappingVersions). Step 4 of the Direct DB connector:
// an admin submits the live column mappings as a version; a different approver (Mapping.Approve)
// approves or rejects it; erasure jobs run only on the approved version.
export const DENIED_PREFIX = "Access denied.";
export const isDenied = (error) => typeof error === "string" && error.startsWith(DENIED_PREFIX);

async function apiFetch(path, opts = {}) {
    const res = await rawFetch(path, opts);
    if (res.ok || res.status !== 403) return res;
    const perm = requiredPermission(opts.method || "GET", path);
    if (APPROVER_PERMS.includes(perm)) return { ...res, denied: true, error: APPROVER_ONLY_MESSAGE };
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
const notFound = (res, text) => (!res.ok && res.status === 404 && !res.data?.message && !res.data?.Message ? { ...res, error: text } : res);

export const VERSION_STATUSES = [
    { value: 0, key: "PendingApproval", label: "Pending approval", tone: "warn" },
    { value: 1, key: "Approved", label: "Approved", tone: "ok" },
    { value: 2, key: "Rejected", label: "Rejected", tone: "bad" },
    { value: 3, key: "Superseded", label: "Superseded", tone: "muted" },
    { value: 4, key: "Withdrawn", label: "Withdrawn", tone: "muted" },
];
const toNum = (table, v, fallback = 0) => {
    if (typeof v === "number") return v;
    const hit = table.find((t) => String(t.key).toLowerCase() === String(v ?? "").toLowerCase());
    return hit ? hit.value : fallback;
};
export const versionStatusLabel = (v) => VERSION_STATUSES.find((t) => t.value === toNum(VERSION_STATUSES, v, -1))?.label ?? String(v ?? "-");
export const versionStatusTone = (v) => VERSION_STATUSES.find((t) => t.value === toNum(VERSION_STATUSES, v, -1))?.tone ?? "muted";

function normSummary(v) {
    return {
        id: str(v, "id", "Id"),
        dataSourceId: str(v, "dataSourceId", "DataSourceId"),
        versionNumber: Number(g(v, "versionNumber") ?? 0),
        status: toNum(VERSION_STATUSES, g(v, "status"), 0),
        mappingCount: Number(g(v, "mappingCount") ?? 0),
        tableCount: Number(g(v, "tableCount") ?? 0),
        exemptCount: Number(g(v, "exemptCount") ?? 0),
        sensitiveCount: Number(g(v, "sensitiveCount") ?? 0),
        snapshotHash: str(v, "snapshotHash", "SnapshotHash"),
        submittedBy: str(v, "submittedByUserId", "SubmittedByUserId"),
        submittedAt: g(v, "submittedAtUtc"),
        submitNote: str(v, "submitNote", "SubmitNote"),
        decidedBy: g(v, "decidedByUserId") ? str(v, "decidedByUserId") : "",
        decidedAt: g(v, "decidedAtUtc"),
        decisionNote: str(v, "decisionNote", "DecisionNote"),
    };
}

function normChanges(c) {
    if (!c) return { isFirstVersion: true, added: [], removed: [], changed: [] };
    return {
        isFirstVersion: !!g(c, "isFirstVersion"),
        added: asArray(g(c, "added")),
        removed: asArray(g(c, "removed")),
        changed: asArray(g(c, "changed")).map((ch) => ({
            column: str(ch, "column", "Column"),
            changes: asArray(g(ch, "changes")).map((f) => ({ field: str(f, "field", "Field"), from: str(f, "from", "From"), to: str(f, "to", "To") })),
        })),
    };
}

function normDetail(d) {
    return {
        version: normSummary(g(d, "version") || {}),
        changes: normChanges(g(d, "changes")),
        warnings: asArray(g(d, "warnings")),
        liveChangedSinceSubmit: !!g(d, "liveChangedSinceSubmit"),
    };
}

function normStatus(s) {
    return {
        dataSourceId: str(s, "dataSourceId", "DataSourceId"),
        approvalRequired: !!g(s, "approvalRequired"),
        approved: g(s, "approved") ? normSummary(g(s, "approved")) : null,
        pending: g(s, "pending") ? normSummary(g(s, "pending")) : null,
        hasUnsubmittedChanges: !!g(s, "hasUnsubmittedChanges"),
        liveMappingCount: Number(g(s, "liveMappingCount") ?? 0),
    };
}

export async function getVersionStatus(dataSourceId) {
    const res = await apiFetch(`/api/MappingVersions/datasource/${seg(dataSourceId)}/status`);
    return res.ok ? { ...res, data: normStatus(res.data) } : res;
}

// Approver's inbox: every waiting version of the organisation in one call (needs Mapping.Approve).
export async function getPendingVersions() {
    const res = await apiFetch("/api/MappingVersions/pending");
    if (!res.ok) return res;
    const data = asArray(res.data).map((row) => ({
        ...normSummary(g(row, "version") || {}),
        sourceName: str(row, "dataSourceName", "DataSourceName"),
        submittedByName: str(row, "submittedByName", "SubmittedByName"),
        canApprove: !!g(row, "canApprove"),
    }));
    return { ...res, data };
}

export async function getVersions(dataSourceId) {
    const res = await apiFetch(`/api/MappingVersions/datasource/${seg(dataSourceId)}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normSummary) } : res;
}

export async function getVersion(id) {
    const res = await apiFetch(`/api/MappingVersions/${seg(id)}`);
    return res.ok ? { ...res, data: normDetail(res.data) } : notFound(res, "This mapping version was not found.");
}

// 422 on submit: the body carries { message, errors, warnings } instead of the usual { message } shape.
function submitError(res) {
    if (res.ok || res.status !== 422) return res;
    const errors = asArray(g(res.data || {}, "errors"));
    const warnings = asArray(g(res.data || {}, "warnings"));
    return { ...res, error: res.error, errors, warnings };
}

export async function submitVersion(dataSourceId, note) {
    const res = await apiFetch(`/api/MappingVersions/datasource/${seg(dataSourceId)}/submit`, { method: "POST", body: { note: note?.trim() || null } });
    if (!res.ok) return submitError(res);
    return { ...res, data: normSummary(g(res.data, "version") || res.data) };
}

export async function withdrawVersion(id) {
    const res = await apiFetch(`/api/MappingVersions/${seg(id)}/withdraw`, { method: "POST" });
    return res.ok ? { ...res, data: normSummary(res.data) } : notFound(res, "This version was not found. It may already have been decided.");
}

export async function approveVersion(id, note) {
    const res = await apiFetch(`/api/MappingVersions/${seg(id)}/approve`, { method: "POST", body: { note: note?.trim() || null } });
    return res.ok ? { ...res, data: normSummary(res.data) } : notFound(res, "This version was not found. It may already have been decided.");
}

export async function rejectVersion(id, reason) {
    const res = await apiFetch(`/api/MappingVersions/${seg(id)}/reject`, { method: "POST", body: { reason: reason?.trim() || null } });
    return res.ok ? { ...res, data: normSummary(res.data) } : notFound(res, "This version was not found. It may already have been decided.");
}
