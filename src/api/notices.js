import { apiFetch } from "./client.js";
import { asArray } from "../utils/breach.js";
import { normalizeNoticeDetail } from "../utils/notices.js";

const EMPTY_GUID = "00000000-0000-0000-0000-000000000000";
const seg = (id) => encodeURIComponent(id);
const msg = (res, fallback) => res.data?.message ?? res.data?.Message ?? fallback;

const HINT_KEY = "pg.notice.hints";
const readHints = () => {
    try {
        const all = JSON.parse(localStorage.getItem(HINT_KEY) || "{}");
        return all && typeof all === "object" ? all : {};
    } catch {
        return {};
    }
};
export const getNoticeHint = (id) => readHints()[id] || {};
export function setNoticeHint(id, patch) {
    if (!id) return;
    try {
        const all = readHints();
        all[id] = { ...all[id], ...patch };
        localStorage.setItem(HINT_KEY, JSON.stringify(all));
    } catch {
    }
}

const pick = (o, ...keys) => {
    for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null) return o[k];
    return null;
};
const str = (o, ...keys) => String(pick(o, ...keys) ?? "");
export async function getNotices() {
    const res = await apiFetch("/api/Notice/all");
    if (!res.ok) return res;
    return {
        ...res,
        data: asArray(res.data).map((n) => ({
            id: str(n, "id", "Id"),
            code: str(n, "code", "Code"),
            title: str(n, "title", "Title"),
            status: str(n, "status", "Status") || "Draft",
            purposesCount: Number(pick(n, "purposesCount", "PurposesCount") ?? 0),
            version: Number(pick(n, "version", "Version") ?? 1),
            hash: str(n, "sha256Hash", "Sha256Hash"),
            createdAt: pick(n, "createdAt", "CreatedAt"),
        })),
    };
}

export async function getNotice(id) {
    const res = await apiFetch(`/api/Notice/${seg(id)}`);
    if (!res.ok) return res.status === 404 ? { ...res, error: "This notice was not found." } : res;
    return { ...res, data: normalizeNoticeDetail(res.data, getNoticeHint(id)) };
}

export async function createNotice({ code, title, summary, primaryLanguage }) {
    const res = await apiFetch("/api/Notice/create", {
        method: "POST",
        body: { code: code.trim().toUpperCase().replace(/\s+/g, "_"), title: title.trim(), summary: summary.trim(), primaryLanguage },
    });
    if (!res.ok) return res;
    const id = str(res.data, "noticeId", "NoticeId");
    setNoticeHint(id, { defaultLanguage: primaryLanguage });
    return { ...res, data: { id } };
}

export async function updateNotice(id, form) {
    const translations = [...form.translations]
        .sort((a, b) => (a.language === form.defaultLanguage ? -1 : b.language === form.defaultLanguage ? 1 : 0))
        .map((t) => ({ languageCode: t.language, title: t.title.trim(), summary: t.summary.trim(), isTranslated: !!t.isTranslated }));

    const res = await apiFetch(`/api/Notice/${seg(id)}`, {
        method: "PUT",
        body: { noticeTemplateId: form.templateId || EMPTY_GUID, purposes: form.purposes, translations },
    });
    if (!res.ok) {
        if (/template not found/i.test(res.error || "")) setNoticeHint(id, { templateId: "" });
        return res;
    }
    setNoticeHint(id, { templateId: form.templateId, ...(form.defaultLanguage && { defaultLanguage: form.defaultLanguage }) });
    return { ...res, data: { message: msg(res, "Notice saved.") } };
}

export async function publishNotice(id) {
    const res = await apiFetch(`/api/Notice/${seg(id)}/publish`, { method: "PUT" });
    return res.ok ? { ...res, data: { message: msg(res, "Notice published.") } } : res;
}

export async function createNoticeVersion(id) {
    const res = await apiFetch(`/api/Notice/${seg(id)}/create-version`, { method: "POST" });
    if (!res.ok) return res;
    const newId = String(res.data?.noticeId ?? res.data?.NoticeId ?? "");
    setNoticeHint(newId, getNoticeHint(id));
    return { ...res, data: { id: newId, message: msg(res, "New version created.") } };
}

const isLive = (n) => String(n.status || "").toLowerCase() !== "draft";

const prettyCode = (code) =>
    String(code || "")
        .replace(/[_-]v\d+$/i, "")
        .split(/[_\-\s]+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ");

const englishTitle = (detail, code) => {
    const en = (detail?.translations || []).find((t) => t.language.toLowerCase().startsWith("en") && t.title);
    return en?.title || prettyCode(code);
};

export async function getConsentNotices() {
    const res = await getNotices();
    if (!res.ok) return res;
    const live = res.data.filter(isLive);
    const data = await Promise.all(
        live.map(async (n) => {
            const d = await getNotice(n.id);
            const detail = d.ok ? d.data : null;
            return { ...n, detail, title: englishTitle(detail, n.code) };
        }),
    );
    return { ...res, data };
}
