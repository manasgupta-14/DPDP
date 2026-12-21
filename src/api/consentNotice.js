import { getNotice, getNotices } from "./notice.js";
import { toTime } from "../utils/audit.js";

const isLive = (n) => String(n.status || "").toLowerCase() !== "draft";

const prettyCode = (code) =>
    String(code || "")
        .replace(/[_-]v\d+$/i, "")
        .split(/[_\-\s]+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ");

const englishTitle = (detail, code) => {
    const en = (detail?.translations || []).find((t) => t.languageCode.toLowerCase().startsWith("en") && t.title);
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

export function pickNoticeForConsent(notices, record) {
    if (!Array.isArray(notices) || notices.length === 0) return null;
    const given = toTime(record?.submittedAt);
    // Single pass, O(n): latest notice up to the consent date, else the earliest.
    let match = null;
    let matchTime = 0;
    let earliest = null;
    let earliestTime = 0;
    for (const n of notices) {
        const t = toTime(n.createdAt);
        if (!earliest || t < earliestTime) [earliest, earliestTime] = [n, t];
        if ((!given || t <= given) && (!match || t >= matchTime)) [match, matchTime] = [n, t];
    }
    return match ?? earliest;
}

export async function getConsentNoticeDetail(id) {
    return getNotice(id);
}

export const noticeLangOf = (language) => String(language || "en").toLowerCase().split("-")[0] || "en";

export function noticeTextFor(detail, language) {
    const list = detail?.translations || [];
    const lang = noticeLangOf(language);
    const t = list.find((x) => x.languageCode.toLowerCase() === lang && x.title) || list.find((x) => x.title) || null;
    return { title: t?.title || "", summary: t?.summary || "", languageCode: t?.languageCode || "", matchedLanguage: !!t && t.languageCode.toLowerCase() === lang };
}
