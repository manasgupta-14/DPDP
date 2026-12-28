import { apiFetch as rawFetch } from "./client.js";
import { deniedMessage } from "./connector.js";
import { requiredPermission } from "./permissionMap.js";
import { asArray } from "../utils/breach.js";

async function apiFetch(path, opts = {}) {
    const res = await rawFetch(path, opts);
    if (res.ok || res.status !== 403) return res;
    return { ...res, error: deniedMessage(requiredPermission(opts.method || "GET", path)) };
}

const url = (id, action = "") => `/api/ErasureTasks/${encodeURIComponent(id)}${action}`;

export async function getErasureTasks({ open = true, page = 1, pageSize = 20 } = {}) {
    const res = await apiFetch(`/api/ErasureTasks?open=${open}&page=${page}&pageSize=${pageSize}`);
    return res.ok ? { ...res, data: { rows: asArray(res.data?.items), total: Number(res.data?.totalCount) || 0 } } : res;
}

export const getErasureTask = (id) => apiFetch(url(id));

export const checkErasureTask = (id) => apiFetch(url(id, "/check"), { method: "POST", timeoutMs: 60000 });

export const completeErasureTask = (id, { note, confirmWithoutCheck = false }) =>
    apiFetch(url(id, "/done"), { method: "POST", body: { note: note.trim() || null, confirmWithoutCheck }, timeoutMs: 60000 });
