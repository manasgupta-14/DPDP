import { useMemo } from "react";
import { getSession } from "./authStore.js";

export function hasPermission(list, permission) {
    if (!permission) return true;
    const want = String(permission).toLowerCase();
    const group = `${want.split(".")[0]}.*`;
    return (list || []).some((p) => {
        const have = String(p).toLowerCase();
        return have === want || have === group || have === "*";
    });
}

export function hasAnyPermission(list, permissions) {
    if (!permissions || permissions.length === 0) return true;
    return [].concat(permissions).some((p) => hasPermission(list, p));
}

export function sessionPermissions() {
    return getSession()?.permissions ?? [];
}

// The server keeps these two for the DPO / DeputyDPO role only and does not accept wildcards ("*", "Mapping.*") for them.
// Any other role gets 403, so the UI must not show or call them either.
const APPROVER_ONLY = new Set(["mapping.approve", "compliancejob.approve"]);
const isApproverSession = () => [].concat(getSession()?.role ?? []).some((r) => /^(dpo|deputydpo)$/i.test(String(r).replace(/[\s_-]/g, "")));

export const canNow = (permissions) => {
    const wanted = [].concat(permissions ?? []);
    if (wanted.length === 0) return true;
    const have = sessionPermissions();
    return wanted.some((p) => {
        if (!APPROVER_ONLY.has(String(p).toLowerCase())) return hasPermission(have, p);
        return isApproverSession() && have.some((h) => String(h).toLowerCase() === String(p).toLowerCase());
    });
};

// Org-wide roles see every branch. Everyone else is limited to their own org unit ("deny by default").
const ORG_WIDE_ROLES = ["superadmin", "systemadmin", "admin", "dpo"];
// "Super" roles may create/edit admin-level roles and assign them to users. Change this one list if the backend rule differs.
const SUPER_ROLES = ["superadmin", "systemadmin"];
const ADMIN_LEVEL_ROLES = ["superadmin", "systemadmin", "admin", "dpo"];

const roleList = (role) => [].concat(role ?? []).map((r) => String(r).trim().toLowerCase());

export const isOrgWideRole = (role) => roleList(role).some((r) => ORG_WIDE_ROLES.includes(r));
export const isOrgWideNow = () => isOrgWideRole(getSession()?.role);
export const isSuperNow = () => roleList(getSession()?.role).some((r) => SUPER_ROLES.includes(r));
export const isAdminLevelRoleName = (name) => ADMIN_LEVEL_ROLES.includes(String(name ?? "").trim().toLowerCase());
export const currentUserId = () => String(getSession()?.userId ?? "").toLowerCase();

// Role names a non-super user must not pick for someone else.
export const assignableRoles = (roles) => (isSuperNow() ? roles : roles.filter((r) => !isAdminLevelRoleName(r.name)));

// True when the signed-in user may hand out this role. Admin-level roles stay in the list but are greyed out for non-super users.
export const canAssignRoleName = (name) => isSuperNow() || !isAdminLevelRoleName(name);

export function useAccess() {
    return useMemo(() => {
        const list = sessionPermissions();
        const can = (permissions) => hasAnyPermission(list, permissions);
        return { permissions: list, can };
    }, []);
}