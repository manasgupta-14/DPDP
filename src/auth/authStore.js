import { apiFetch } from "../api/client.js";
import { clearSession, getSessionData, hasSession, purgeLegacyTokens, setSession } from "./tokenStorage.js";
import { toSystemName } from "./permissionNames.js";

export async function registerUser({ name, email, organisation, phone, password }) {
    const res = await apiFetch("/api/Auth/register-tenant", {
        method: "POST",
        auth: false,
        body: {
            organizationName: organisation.trim(),
            adminFullName: name.trim(),
            adminEmail: email.trim().toLowerCase(),
            adminPhoneNumber: phone.trim(),
            adminPassword: password,
        },
    });

    if (!res.ok) {
        let error = res.error.replace(/^Database error:\s*/i, "");
        if (/inner exception|duplicate|unique/i.test(error)) {
            error = "Could not create the account. This email may already be registered.";
        }
        return { ok: false, error };
    }
    return { ok: true, data: res.data };
}

// Login is two steps now (the backend sends a 6-digit OTP to the user's email):
// 1) POST /api/Auth/login        -> { otpRequired: true, message }  (401 { message } for a wrong password / disabled account)
// 2) POST /api/Auth/verify-otp   -> { token }                       (401 { message: "Invalid or expired OTP" })
// The backend sends the OTP e-mail (SMTP) before it answers /login, so allow more than the default 15 s.
const AUTH_TIMEOUT_MS = 45000;
const apiMessage = (data) => String(data?.message ?? data?.Message ?? data?.error ?? data?.Error ?? "").trim();
// Backend rate limit (10 tries per minute per IP on login / verify-otp) answers 429 with { message }.
const TOO_MANY = "Too many attempts. Please wait a minute and try again.";
const failure = (res) => (res.status === 429 ? apiMessage(res.data) || TOO_MANY : apiMessage(res.data) || res.error);

export async function requestLoginOtp({ email, password }) {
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
        return { ok: false, error: failure(res) };
    }

    if (res.data?.otpRequired === false || res.data?.OtpRequired === false) {
        return { ok: false, error: "The server did not ask for an OTP. Please contact your administrator." };
    }
    return { ok: true, message: apiMessage(res.data) || "OTP sent to your email address. Valid for 5 minutes." };
}

export async function verifyLoginOtp({ email, otp }) {
    // The backend answers with a Set-Cookie (HttpOnly) - the browser keeps it, JavaScript never sees the token.
    const res = await apiFetch("/api/Auth/verify-otp", {
        method: "POST",
        auth: false,
        timeoutMs: AUTH_TIMEOUT_MS,
        body: { email: email.trim().toLowerCase(), otp: String(otp).trim() },
    });

    if (!res.ok) {
        if (res.status === 401) return { ok: false, error: apiMessage(res.data) || "Invalid or expired OTP." };
        return { ok: false, error: failure(res) };
    }

    // Ask the server who we are now that the cookie is set.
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
    if (!res.ok) return { ok: false, error: failure(res) };
    return { ok: true, message: apiMessage(res.data) || "Password reset OTP sent to your email address. Valid for 10 minutes." };
}

export async function resetPassword({ email, otp, newPassword, confirmPassword }) {
    const res = await apiFetch("/api/Auth/reset-password", {
        method: "POST",
        auth: false,
        timeoutMs: AUTH_TIMEOUT_MS,
        body: { email: email.trim().toLowerCase(), otp: String(otp).trim(), newPassword, confirmPassword },
    });
    if (!res.ok) return { ok: false, error: failure(res) };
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
            const name = toSystemName(moduleName, a?.actionName ?? a?.ActionName);
            if (name) names.add(name);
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

export function homePath(session = getSession()) {
    if (isAdmin(session)) return "/dashboard";
    if (isDpo(session)) return "/dpo";
    return "/user";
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
