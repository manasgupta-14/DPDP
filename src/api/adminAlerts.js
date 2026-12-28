import { apiFetch } from "./client.js";
import { getMyPendingCampaigns } from "./campaign.js";
import { formatDay, typeLabel } from "../utils/campaign.js";
import { getPrivacyRequestList } from "./privacyRequest.js";
import { formatDate } from "../utils/breach.js";
import { toTime } from "../utils/audit.js";
import { getPendingVersions } from "./mappingVersions.js";
import { getNotifications, getUnreadCount } from "./notifications.js";
import { canNow } from "../auth/access.js";

const DONE_REQUEST = /^(fulfilled|rejected|withdrawn|expired)$/i;
const time = (d) => toTime(d);
const day = (d) => (d ? formatDate(d) : "");

async function getUnreadNotifications() {
    const count = await getUnreadCount();
    return count.ok && count.data === 0 ? { ok: true, data: [] } : getNotifications();
}

// One server call for the heavy sections: the server sends only open items (and at most `take` of each),
// instead of the browser loading every grievance, incident, DPIA, erasure and import every 30 seconds.
async function getOpenItems() {
    const res = await apiFetch("/api/Alerts/admin?take=20");
    if (!res.ok) return { grievances: null, breaches: null, dpias: null, erasures: null, erasureTasks: null, imports: null };
    const d = res.data || {};
    const list = (s) => (s && Array.isArray(s.items) ? s.items : null);
    return { grievances: list(d.grievances), breaches: list(d.breaches), dpias: list(d.dpias), erasures: list(d.erasures), erasureTasks: list(d.erasureTasks), imports: list(d.imports) };
}

export async function getAdminAlerts() {
    const skip = { ok: false, denied: true, error: "" };
    const [open, requests, tasks] = await Promise.all([
        getOpenItems(),
        canNow(["PrivacyRequest.View"]) ? getPrivacyRequestList({ page: 1, pageSize: 25 }) : skip,
        getMyPendingCampaigns(),
    ]);
    const items = [];

    if (tasks.ok) {
        tasks.data.filter((c) => c.id).forEach((c) =>
            items.push({
                kind: "task",
                key: `t-${c.id}`,
                title: c.title,
                meta: ["My task", typeLabel(c.type), c.endDate ? `respond by ${formatDay(c.endDate)}` : ""].filter(Boolean).join(" · "),
                to: "/dashboard/my-tasks",
                at: Number.MAX_SAFE_INTEGER - 2,
            }),
        );
    }
    (open.grievances || []).forEach((g) =>
        items.push({ kind: "grievance", key: `g-${g.id}`, title: g.title || "Untitled grievance", meta: ["Grievance", g.status, day(g.at)].filter(Boolean).join(" · "), to: `/dashboard/grievances/${encodeURIComponent(g.id)}`, at: time(g.at) }),
    );
    (open.breaches || []).forEach((i) =>
        items.push({ kind: "breach", key: `b-${i.id}`, title: i.title, meta: ["Breach", i.status, day(i.at)].filter(Boolean).join(" · "), to: `/dashboard/breach?incident=${encodeURIComponent(i.id)}`, at: time(i.at) }),
    );
    if (requests.ok) {
        requests.data.rows.filter((r) => r.id && !DONE_REQUEST.test(r.status)).forEach((r) =>
            items.push({
                kind: "rights",
                key: `r-${r.id}`,
                title: `${r.type || "Rights"} request ${r.reference}`.trim(),
                meta: ["Rights request", r.overdue ? "Overdue" : r.status, r.deadline ? `due ${day(r.deadline)}` : ""].filter(Boolean).join(" · "),
                to: `/dashboard/rights-requests/${encodeURIComponent(r.id)}`,
                at: r.overdue ? Number.MAX_SAFE_INTEGER : time(r.createdAt),
            }),
        );
    }
    (open.dpias || []).forEach((d) =>
        items.push({ kind: "dpia", key: `d-${d.id}`, title: d.title || "Untitled DPIA", meta: ["DPIA", d.status, day(d.at)].filter(Boolean).join(" · "), to: `/dashboard/dpia/${encodeURIComponent(d.id)}`, at: time(d.at) }),
    );
    (open.erasures || []).forEach((e) => {
        const late = /overdue/i.test(e.status);
        items.push({
            kind: "erasure",
            key: `e-${e.id}`,
            title: `${e.action || "Erasure"} ${e.reference || "record"}`.trim(),
            meta: ["Retention & erasure", late ? "Overdue" : e.status, e.policy, e.at ? `due ${day(e.at)}` : ""].filter(Boolean).join(" · "),
            to: "/dashboard/retention",
            at: late ? Number.MAX_SAFE_INTEGER - 1 : time(e.at),
        });
    });
    (open.erasureTasks || []).forEach((t) =>
        items.push({ kind: "erasure", key: `et-${t.id}`, title: t.title || "Erasure task", meta: ["Erasure task", "Waiting for action", t.reference, t.at ? day(t.at) : ""].filter(Boolean).join(" · "), to: `/dashboard/connectors?tab=tasks&task=${encodeURIComponent(t.id)}`, at: time(t.at) }),
    );

    (open.imports || []).forEach((j) =>
        items.push({ kind: "import", key: `i-${j.id}`, title: j.title, meta: ["Import", j.action, day(j.at)].filter(Boolean).join(" · "), to: "/dashboard/ingestion", at: time(j.at) }),
    );

    const [pending, notes] = await Promise.all([
        canNow(["Mapping.Approve"]) ? getPendingVersions() : skip,
        getUnreadNotifications(),
    ]);
    const canApproveMapping = canNow(["Mapping.Approve"]);
    const alerts = notes.ok ? notes.data.filter((n) => n.id && (canApproveMapping || n.entityType !== "MappingVersion")) : [];
    const used = new Set();
    if (pending.ok) {
        pending.data.filter((v) => v.id && v.canApprove).forEach((v) => {
            const note = alerts.find((n) => n.entityId === v.id);
            if (note) used.add(note.id);
            items.push({
                kind: "mapping",
                key: `m-${v.id}`,
                title: `${v.sourceName} mapping version ${v.versionNumber}`,
                meta: ["Mapping approval", v.submittedByName ? `by ${v.submittedByName}` : "Waiting for approval", day(v.submittedAt)].filter(Boolean).join(" · "),
                to: `/dashboard/mapping-approvals?version=${encodeURIComponent(v.id)}`,
                at: time(v.submittedAt),
                notificationId: note?.id,
            });
        });
    }
    alerts.filter((n) => !used.has(n.id)).forEach((n) => {
        const mapping = n.entityType === "MappingVersion" && n.entityId;
        items.push({
            kind: "mapping",
            key: mapping ? `m-${n.entityId}` : `m-n-${n.id}`,
            title: n.title,
            meta: n.message,
            to: mapping ? `/dashboard/mapping-approvals?version=${encodeURIComponent(n.entityId)}` : undefined,
            at: time(n.createdAt),
            notificationId: n.id,
        });
    });

    items.sort((a, b) => b.at - a.at);
    return { total: items.length, items, all: items.map(({ kind, key }) => ({ kind, key })) };
}