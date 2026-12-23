import { apiFetch } from "./client.js";
import { asArray } from "../utils/breach.js";
import { normalizeGrievance } from "../utils/grievance.js";

const seg = (v) => encodeURIComponent(String(v));

export async function getAllGrievances() {
    const res = await apiFetch("/api/Grievance/all");
    return res.ok ? { ...res, data: asArray(res.data).map(normalizeGrievance) } : res;
}

// One page of grievances, filtered and sorted (newest first) by the server.
export async function getGrievancesPage({ page = 1, pageSize = 10, search, status, severity } = {}) {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    const set = (k, v) => {
        if (v !== undefined && v !== null && String(v).trim() !== "") params.set(k, String(v).trim());
    };
    set("search", search);
    set("status", status);
    set("severity", severity);
    const res = await apiFetch(`/api/Grievance/all?${params}`);
    if (!res.ok) return res;
    const d = res.data || {};
    return { ...res, data: { rows: asArray(d.items).map(normalizeGrievance), total: Number(d.totalCount) || 0 } };
}

// Totals counted by the server: { total, open, inProgress, resolved, escalated }.
export async function getGrievanceStats() {
    const res = await apiFetch("/api/Grievance/stats");
    if (!res.ok) return res;
    const d = res.data || {};
    const n = (v) => Number(v) || 0;
    return { ...res, data: { total: n(d.total), open: n(d.open), inProgress: n(d.inProgress), resolved: n(d.resolved), escalated: n(d.escalated) } };
}

export async function getMyGrievances() {
    const res = await apiFetch("/api/Grievance/my-grievances");
    return res.ok ? { ...res, data: asArray(res.data).map(normalizeGrievance) } : res;
}

export async function getGrievance(id) {
    const res = await apiFetch(`/api/Grievance/${seg(id)}`);
    if (res.ok) return { ...res, data: normalizeGrievance(res.data) };
    if (res.status === 404) return { ...res, error: "This grievance was not found." };
    return res;
}

export async function raiseGrievance({ subject, description, category }) {
    const res = await apiFetch("/api/Grievance/raise", {
        method: "POST",
        body: { subject: subject.trim(), description: description.trim(), category },
    });
    if (!res.ok) return res;
    return { ...res, data: { ticketId: res.data?.ticketId ?? res.data?.TicketId ?? "" } };
}

export function assignGrievance(id) {
    return apiFetch(`/api/Grievance/${seg(id)}/assign`, { method: "PATCH" });
}

export function resolveGrievance(id) {
    return apiFetch(`/api/Grievance/${seg(id)}/resolve`, { method: "PATCH" });
}

export function replyGrievance(id, { messageText, isInternal }) {
    return apiFetch(`/api/Grievance/${seg(id)}/reply`, {
        method: "POST",
        body: { messageText: messageText.trim(), isInternal: !!isInternal },
    });
}

export function escalateGrievance(id, { title, breachDescription, severity }) {
    return apiFetch(`/api/Grievance/${seg(id)}/escalate-to-breach`, {
        method: "POST",
        body: { title: title.trim(), breachDescription: breachDescription.trim(), severity },
    });
}
