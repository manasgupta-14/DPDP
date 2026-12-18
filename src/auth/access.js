import { useMemo } from "react";
import { getSession } from "./authStore.js";

// Approval permissions are never covered by a wildcard ("*", "Mapping.*"): the server wants the exact name in the token.
// SuperAdmin and SystemAdmin do not get them by default, and any other role holds them only when a role editor turned them on.
const EXACT_ONLY = new Set(["mapping.approve", "compliancejob.approve"]);

export function hasPermission(list, permission) {
    if (!permission) return true;
    const want = String(permission).toLowerCase();
    const group = `${want.split(".")[0]}.*`;
    const wildcards = !EXACT_ONLY.has(want);
    return (list || []).some((p) => {
        const have = String(p).toLowerCase();
        return have === want || (wildcards && (have === group || have === "*"));
    });
}

export function hasAnyPermission(list, permissions) {
    if (!permissions || permissions.length === 0) return true;
    return [].concat(permissions).some((p) => hasPermission(list, p));
}

export function sessionPermissions() {
    return getSession()?.permissions ?? [];
}

// What the signed-in user holds right now. Menu items, Approve / Reject buttons and the DSAR download all ask this.
export const canNow = (permissions) => {
    const wanted = [].concat(permissions ?? []);
    if (wanted.length === 0) return true;
    const have = sessionPermissions();
    return wanted.some((p) => hasPermission(have, p));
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