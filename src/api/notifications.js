import { apiFetch } from "./client.js";
import { asArray } from "../utils/breach.js";

// Backend: NotificationsController (/api/Notifications). Each signed-in person only gets their own alerts.
const g = (o, k) => o?.[k] ?? o?.[k.charAt(0).toUpperCase() + k.slice(1)];

const normNotification = (n) => ({
    id: String(g(n, "id") ?? ""),
    title: String(g(n, "title") ?? ""),
    message: String(g(n, "message") ?? ""),
    entityType: String(g(n, "relatedEntityType") ?? ""),
    entityId: String(g(n, "relatedEntityId") ?? ""),
    createdAt: g(n, "createdAtUtc"),
});

export async function getNotifications({ unreadOnly = true, take = 100 } = {}) {
    const res = await apiFetch(`/api/Notifications?unreadOnly=${unreadOnly}&take=${take}`);
    return res.ok ? { ...res, data: asArray(res.data).map(normNotification) } : res;
}

export async function getUnreadCount() {
    const res = await apiFetch("/api/Notifications/unread-count");
    return res.ok ? { ...res, data: Number(g(res.data, "count") ?? 0) } : res;
}

export const markNotificationRead = (id) => apiFetch(`/api/Notifications/${encodeURIComponent(id)}/read`, { method: "POST" });

export const markAllNotificationsRead = () => apiFetch("/api/Notifications/read-all", { method: "POST" });

// Opening a mapping version also clears its server alert.
export async function markEntityAlertsRead(entityId) {
    const res = await getNotifications();
    if (!res.ok) return false;
    const mine = res.data.filter((n) => n.entityId.toLowerCase() === String(entityId).toLowerCase());
    await Promise.all(mine.map((n) => markNotificationRead(n.id)));
    return mine.length > 0;
}
