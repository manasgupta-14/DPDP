// Cookie-based session.
// The JWT now lives in an HttpOnly cookie (kavach_auth_token) that JavaScript cannot read.
// So nothing is saved in localStorage / sessionStorage. The signed-in person's details come from
// GET /api/Auth/me and are kept in memory only; a page reload asks /me again (see restoreSession in authStore.js).

const EXPIRED_KEY = "pg_session_expired";
const RETURN_KEY = "pg_return_to";
const RETURN_MAX_AGE_MS = 30 * 60 * 1000;

let current = null;

const pick = (o, ...keys) => {
    for (const k of keys) {
        const v = o?.[k] ?? o?.[k.charAt(0).toUpperCase() + k.slice(1)];
        if (v !== undefined && v !== null && v !== "") return v;
    }
    return undefined;
};

const toDate = (v) => {
    if (v === undefined || v === null || v === "") return null;
    const n = Number(v);
    const d = Number.isFinite(n) && n > 0 ? new Date(n < 1e12 ? n * 1000 : n) : new Date(String(v));
    return Number.isNaN(d.getTime()) ? null : d;
};

// Name-like fields: use the text, or the nested name if the server sends an object like { name: "Acme" }.
const text = (v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === "object") return text(v.name ?? v.Name ?? v.title);
    const t = String(v).trim();
    return t ? t : null;
};

const list = (v) => (v === undefined || v === null ? [] : [].concat(v)).map(String).filter(Boolean);

// Turns the /api/Auth/me answer into the one session shape the app uses.
export function normalizeMe(raw) {
    const r = raw?.data && typeof raw.data === "object" && !Array.isArray(raw.data) ? raw.data : raw;
    if (!r || typeof r !== "object") return null;
    const userId = pick(r, "userId", "id", "nameid");
    const email = pick(r, "email");
    if (!userId && !email) return null;
    const role = pick(r, "role", "roles");
    const userType = pick(r, "userType") ?? (String(role ?? "") === "DataPrincipal" ? "DataPrincipal" : "InternalUser");
    return {
        userId: userId ? String(userId) : null,
        email: email ? String(email) : null,
        role: role ?? null,
        userType: String(userType),
        organizationId: pick(r, "organizationId", "organisationId") ?? null,
        organizationName: text(pick(r, "organizationName", "organisationName", "orgName", "org", "organization", "organisation")),
        orgUnitId: pick(r, "orgUnitId") ?? null,
        fullName: pick(r, "fullName", "name") ?? null,
        permissions: list(pick(r, "permissions", "permission")),
        expiresAt: toDate(pick(r, "expiresAt", "expiresAtUtc", "expiry", "sessionExpiresAt", "tokenExpiresAt", "exp")),
        issuedAt: toDate(pick(r, "issuedAt", "iat")) ?? new Date(),
    };
}

export function setSession(me) {
    current = normalizeMe(me);
    if (current) clearSessionExpired();
    return current;
}

export function clearSession() {
    current = null;
}

// The signed-in person, or null. A session whose time is up counts as signed out (and remembers why).
export function getSessionData() {
    if (!current) return null;
    if (current.expiresAt && current.expiresAt.getTime() <= Date.now()) {
        current = null;
        markSessionExpired();
        return null;
    }
    return current;
}

export const hasSession = () => !!getSessionData();

// Remembers that the last session ended because it ran out, so /login can say why.
export function markSessionExpired() {
    try {
        sessionStorage.setItem(EXPIRED_KEY, "1");
    } catch {
        return;
    }
}

export function wasSessionExpired() {
    try {
        return sessionStorage.getItem(EXPIRED_KEY) === "1";
    } catch {
        return false;
    }
}

export function clearSessionExpired() {
    try {
        sessionStorage.removeItem(EXPIRED_KEY);
    } catch {
        return;
    }
}

// Page the user wanted before a full-page redirect to /login (router state cannot survive window.location.assign).
// Only a path is stored here, never a token or any personal data.
export function rememberReturnTo(path) {
    try {
        sessionStorage.setItem(RETURN_KEY, JSON.stringify({ path, at: Date.now() }));
    } catch {
        return;
    }
}

export function takeReturnTo() {
    try {
        const raw = sessionStorage.getItem(RETURN_KEY);
        sessionStorage.removeItem(RETURN_KEY);
        if (!raw) return null;
        const { path, at } = JSON.parse(raw);
        return typeof path === "string" && Date.now() - Number(at) < RETURN_MAX_AGE_MS ? path : null;
    } catch {
        return null;
    }
}

// Old builds saved the token in the browser. Remove those leftovers once so nothing readable stays behind.
export function purgeLegacyTokens() {
    try {
        ["pg_auth_token", "pg_signed_in_at"].forEach((k) => {
            sessionStorage.removeItem(k);
            localStorage.removeItem(k);
        });
    } catch {
        return;
    }
}