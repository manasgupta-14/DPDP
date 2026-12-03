import { apiFetch } from "./client.js";
import { asArray } from "../utils/breach.js";
import { normalizeDpia } from "../utils/dpia.js";

// GET /api/Dpia/all sends only id, reference, title, purposes, residual risk and status. The dates and the
// creator (createdAt, createdByUserId, reviewedAt, nextReviewDate, notes, department) come only from
// GET /api/Dpia/{id}. The DPO queue, the "oldest waiting" age, the monthly chart and "due for re-review"
// need them, so each DPIA's details are fetched once and reused until its status changes.
const detailCache = new Map();
const DETAIL_FIELDS = ["createdAt", "createdByUserId", "reviewedAt", "reviewedByUserId", "nextReviewDate", "reviewNotes", "assessmentDetails", "department"];

async function withDetails(items) {
    const missing = items.filter((d) => d.id && !detailCache.has(`${d.id}|${d.status}`));
    const queue = [...missing];
    const worker = async () => {
        while (queue.length) {
            const d = queue.shift();
            const r = await apiFetch(`/api/Dpia/${encodeURIComponent(d.id)}`);
            if (r.ok) detailCache.set(`${d.id}|${d.status}`, normalizeDpia(r.data));
        }
    };
    await Promise.all(Array.from({ length: Math.min(5, queue.length) }, worker));
    return items.map((d) => {
        const full = detailCache.get(`${d.id}|${d.status}`);
        if (!full) return d;
        const extra = {};
        for (const k of DETAIL_FIELDS) if (d[k] === undefined || d[k] === null || d[k] === "") extra[k] = full[k];
        return { ...d, ...extra };
    });
}

export async function getAllDpia() {
    const res = await apiFetch("/api/Dpia/all");
    if (!res.ok) return res;
    const items = asArray(res.data).map(normalizeDpia);
    return { ...res, data: await withDetails(items) };
}

export async function getDpia(id) {
    const res = await apiFetch(`/api/Dpia/${encodeURIComponent(id)}`);
    if (res.ok) return { ...res, data: normalizeDpia(res.data) };
    if (res.status === 404) return { ...res, error: "This DPIA was not found, or you do not have access to it." };
    return res;
}

export async function createDpia(payload) {
    const res = await apiFetch("/api/Dpia/create", { method: "POST", body: payload });
    return res.ok ? { ...res, data: normalizeDpia(res.data?.data ?? res.data) } : res;
}

export async function reviewDpia(id, { action, reviewNotes }) {
    return apiFetch(`/api/Dpia/${encodeURIComponent(id)}/review`, {
        method: "PUT",
        body: { action, reviewNotes: reviewNotes?.trim() || null },
    });
}
