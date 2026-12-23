import { apiFetch } from "./client.js";
import { asArray } from "../utils/breach.js";
import { normalizeLog } from "../utils/audit.js";

const DENIED = "Your role does not have the \"Audit.View\" permission needed to open the audit trail. Ask an admin to add it in Roles & permissions.";

// One page of the audit trail, filtered by the server.
// filters: { search, action, table, outcome, from, to } (from/to are yyyy-mm-dd in local time).
export async function getAuditPage({ page = 1, pageSize = 20, search, action, table, outcome, from, to } = {}) {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    const set = (k, v) => {
        if (v !== undefined && v !== null && String(v).trim() !== "") params.set(k, String(v).trim());
    };
    set("search", search);
    set("action", action);
    set("table", table);
    set("outcome", outcome);
    if (from) params.set("from", new Date(`${from}T00:00:00`).toISOString());
    if (to) params.set("to", new Date(`${to}T23:59:59.999`).toISOString());
    const res = await apiFetch(`/api/Audit/logs?${params}`);
    if (res.ok) {
        const d = res.data || {};
        return { ...res, data: { rows: asArray(d.items).map(normalizeLog), total: Number(d.totalCount) || 0, page: Number(d.page) || page, pageSize: Number(d.pageSize) || pageSize } };
    }
    if (res.status === 403) return { ...res, error: DENIED };
    return res;
}

// Totals for the tiles and the choices for the filter boxes, for the whole trail.
export async function getAuditSummary() {
    const res = await apiFetch("/api/Audit/logs/summary");
    if (res.ok) {
        const d = res.data || {};
        return {
            ...res,
            data: {
                counts: { total: Number(d.total) || 0, create: Number(d.create) || 0, update: Number(d.update) || 0, delete: Number(d.delete) || 0, failed: Number(d.failed) || 0 },
                tables: asArray(d.tables),
                actions: asArray(d.actions),
                outcomes: asArray(d.outcomes),
            },
        };
    }
    if (res.status === 403) return { ...res, error: DENIED };
    return res;
}

export async function getAuditLogs() {
    const res = await apiFetch("/api/Audit/logs");
    if (res.ok) return { ...res, data: asArray(res.data).map(normalizeLog) };
    if (res.status === 403) return { ...res, error: "Your role does not have the \"Audit.View\" permission needed to open the audit trail. Ask an admin to add it in Roles & permissions." };
    return res;
}
