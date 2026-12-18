import { apiFetch } from "../api/client.js";
import { clearSession, getSessionData, hasSession, purgeLegacyTokens, setSession } from "./tokenStorage.js";
import { toSystemName } from "./permissionNames.js";

// Register is two steps (the backend e-mails a 6-digit OTP before the workspace is created):
// 1) POST /api/Auth/register-tenant           -> 200 { otpRequired: true, message } | 400 { Error }
// 2) POST /api/Auth/verify-registration-otp   -> 200 { success, organizationId, adminId } | 401 { message }
const AUTH_TIMEOUT_MS = 45000;
const apiMessage = (data) => String(data?.message ?? data?.Message ?? data?.error ?? data?.Error ?? "").trim();
// Too many login / OTP tries answer 429 with Retry-After (seconds) and { success: false, message: "Too many requests. Try again in 60 seconds." }.
// The client already turns 429 into { error: "Too many requests. Try again in N seconds.", retryAfter: N }.
const failure = (res) => (res.status === 429 ? res.error : apiMessage(res.data) || res.error);
// Every failed auth call returns this shape. retryAfter is set only for 429, so the page can keep its button shut that long.
const fail = (res, error = failure(res)) => (res.status === 429 ? { ok: false, error: res.error, retryAfter: res.retryAfter } : { ok: false, error });

export async function registerUser({ name, email, organisation, phone, password }) {
    const res = await apiFetch("/api/Auth/register-tenant", {
        method: "POST",
        auth: false,
        timeoutMs: AUTH_TIMEOUT_MS,
        body: {
            organizationName: organisation.trim(),
            adminFullName: name.trim(),
            adminEmail: email.trim().toLowerCase(),
            adminPhoneNumber: phone.trim(),
            adminPassword: password,
        },
    });

    if (!res.ok) {
        if (res.status === 429) return fail(res);
        let error = failure(res).replace(/^Database error:\s*/i, "");
        if (/inner exception|duplicate|unique/i.test(error)) {
            error = "Could not create the account. This email may already be registered.";
        }
        return { ok: false, error };
    }
    return { ok: true, message: apiMessage(res.data) || "OTP sent to your email address. Valid for 5 minutes." };
}

export async function verifyRegistrationOtp({ email, otp }) {
    const res = await apiFetch("/api/Auth/verify-registration-otp", {
        method: "POST",
        auth: false,
        timeoutMs: AUTH_TIMEOUT_MS,
        body: { email: email.trim().toLowerCase(), otp: String(otp).trim() },
    });
    if (!res.ok) {
        if (res.status === 401) return { ok: false, error: apiMessage(res.data) || "Invalid or expired OTP." };
        return fail(res);
    }
    return { ok: true, data: res.data };
}

// Login is ONE step now (no OTP): POST /api/Auth/login sets the HttpOnly cookie and answers { success, message }.
// 401 { message } = wrong password / disabled account / lockout text.
export async function loginUser({ email, password }) {
    const res = await apiFetch("/api/Auth/login", {
        method: "POST",
        auth: false,
        timeoutMs: AUTH_TIMEOUT_MS,
        body: { email: email.trim().toLowerCase(), password },
    });

    if (!res.ok) {
        if (res.status === 401) {
            // A 401 with no body did not come from the API (for example a private dev tunnel), so say that.
            const apiError = apiMessage(res.data);
            // Keep the backend text when it says how many tries are left before the 15-minute account lockout.
            if (apiError) return { ok: false, error: /invalid email or password/i.test(apiError) && !/attempt\(s\) remaining/i.test(apiError) ? "Email or password is incorrect." : apiError };
            return { ok: false, error: "The server refused the request before it reached the API (401). If this is the live site, check that the backend tunnel is running and set to Public access." };
        }
        return fail(res);
    }

    // The cookie is set (HttpOnly) - ask the server who we are now.
    const me = await restoreSession();
    if (!me) {
        return { ok: false, error: "Login succeeded but the session could not be started. Check that cookies are allowed for this site and the backend allows this origin (CORS with credentials)." };
    }
    return { ok: true };
}

// Forgot password is two steps too (POST /api/Auth/forgot-password, then POST /api/Auth/reset-password):
// 1) forgot-password -> 200 { otpRequired: true, message } | 400 { message: "No account found with this email address." | "Account is disabled." | ... }
// 2) reset-password  -> 200 { success: true, message }     | 400 { message: "Invalid or expired OTP." | ... }
// The reset OTP is valid for 10 minutes and is separate from the login OTP.
export async function requestPasswordResetOtp({ email }) {
    const res = await apiFetch("/api/Auth/forgot-password", {
        method: "POST",
        auth: false,
        timeoutMs: AUTH_TIMEOUT_MS,
        body: { email: email.trim().toLowerCase() },
    });
    if (!res.ok) return fail(res);
    return { ok: true, message: apiMessage(res.data) || "Password reset OTP sent to your email address. Valid for 10 minutes." };
}

export async function resetPassword({ email, otp, newPassword, confirmPassword }) {
    const res = await apiFetch("/api/Auth/reset-password", {
        method: "POST",
        auth: false,
        timeoutMs: AUTH_TIMEOUT_MS,
        body: { email: email.trim().toLowerCase(), otp: String(otp).trim(), newPassword, confirmPassword },
    });
    if (!res.ok) return fail(res);
    return { ok: true, message: apiMessage(res.data) || "Password reset successful. You can now log in with your new password." };
}

// Called once when the app opens (and again after login): GET /api/Auth/me reads the cookie on the server
// and tells us who is signed in. 401 means "not signed in" - that is normal, not an error.
export async function restoreSession() {
    purgeLegacyTokens();
    const res = await apiFetch("/api/Auth/me", { auth: false, timeoutMs: 10000 });
    if (!res.ok) {
        clearSession();
        return null;
    }
    const me = res.data?.raw ?? res.data;
    const session = setSession(me);
    if (!session || session.userType === "DataPrincipal" || session.permissions.length > 0) return session;
    // /api/Auth/me carries no permissions, so the menu would hide every page that needs one.
    // Ask for them here, before the app opens, so the menu is complete on the first paint.
    const permissions = await loadMyPermissions();
    return permissions.length > 0 ? setSession({ ...me, permissions }) : session;
}

async function loadMyPermissions() {
    const res = await apiFetch("/api/Roles/my-permissions/grouped", { auth: false, timeoutMs: 10000 });
    if (!res.ok) return [];
    const modules = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.$values) ? res.data.$values : [];
    const names = new Set();
    for (const m of modules) {
        const moduleName = m?.moduleName ?? m?.ModuleName;
        const actions = m?.actions ?? m?.Actions;
        for (const a of Array.isArray(actions) ? actions : actions?.$values ?? []) {
            // Prefer the machine name sent by the backend; the display-name table is only a fallback for older backends.
            const sent = String(a?.systemName ?? a?.SystemName ?? "").trim();
            const name = sent || toSystemName(moduleName, a?.actionName ?? a?.ActionName);
            if (name) names.add(name);
            else console.warn(`[permissions] Ignored unknown permission "${moduleName}" / "${a?.actionName ?? a?.ActionName}" - add it to permissionNames.js or send systemName from the API.`);
        }
    }
    return [...names];
}

export function getSession() {
    return getSessionData();
}

export function getProfile() {
    const session = getSessionData();
    if (!session) return null;
    const fallback = (session.email || "Admin").split("@")[0];
    const name = session.fullName || fallback.charAt(0).toUpperCase() + fallback.slice(1);
    return {
        ...session,
        name,
        initials: name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(),
        issuedAt: session.issuedAt,
        claims: {},
    };
}

const MANAGE_PERMISSIONS = ["users.create", "users.edit", "roles.manage"];

export function isDataPrincipal(session = getSession()) {
    return session?.userType === "DataPrincipal";
}

export function isAdmin(session = getSession()) {
    if (isDataPrincipal(session)) return false;
    const roles = [].concat(session?.role ?? []);
    if (roles.some((r) => /admin/i.test(String(r)))) return true;
    return (session?.permissions ?? []).some((p) => MANAGE_PERMISSIONS.includes(String(p).toLowerCase()));
}

export function isDpo(session = getSession()) {
    if (isDataPrincipal(session)) return false;
    const roles = [].concat(session?.role ?? []);
    return roles.some((r) => /^dpo$|^data[\s_-]*protection([\s_-]*officer)?$/i.test(String(r).trim()));
}

const pretty = (r) =>
    String(r ?? "")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase());

export function roleInfo(session = getSession()) {
    const roles = [].concat(session?.role ?? []).map((r) => String(r).trim()).filter(Boolean);
    if (isDataPrincipal(session)) return { key: "customer", label: "Customer", long: "Customer", profileLabel: "My profile" };
    const dpo = roles.find((r) => /^dpo$|^data[\s_-]*protection([\s_-]*officer)?$/i.test(r));
    if (dpo) {
        const name = /^dpo$/i.test(dpo) ? "DPO" : "Data Protection";
        return { key: "dpo", label: name, long: name, profileLabel: `${name} profile` };
    }
    if (roles.some((r) => /admin/i.test(r))) return { key: "admin", label: "Admin", long: "Administrator", profileLabel: "Admin profile" };
    const name = pretty(roles.find((r) => !/^user$|^internal\s*user$/i.test(r)) || "");
    if (isAdmin(session)) return { key: "manager", label: name || "Manager", long: name || "Manager", profileLabel: "My profile" };
    return { key: "user", label: name || "Employee", long: name || "Employee", profileLabel: "My profile" };
}

// Every signed-in staff member (Admin, DPO, Staff or any custom role) uses the same /dashboard.
// What they see inside it (sidebar, cards, pages) is decided only by their permissions.
// Only data principals (customers) have their own /user area.
export function isInternalUser(session = getSession()) {
    return !!session && !isDataPrincipal(session);
}

export function homePath(session = getSession()) {
    return isDataPrincipal(session) ? "/user" : "/dashboard";
}

export const ADMIN_REGISTER_ENABLED = import.meta.env.VITE_ENABLE_ADMIN_REGISTER !== "false";

export function isAuthenticated() {
    return hasSession();
}

export async function logout() {
    const wasSignedIn = hasSession();
    clearSession();
    // The server deletes the cookie (and writes the audit entry). Even if this call fails we are signed out locally.
    if (wasSignedIn) await apiFetch("/api/Auth/logout", { method: "POST" });
}