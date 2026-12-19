import { useMemo } from "react";
import { getSession } from "./authStore.js";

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

export const canNow = (permissions) => {
    const wanted = [].concat(permissions ?? []);
    if (wanted.length === 0) return true;
    const have = sessionPermissions();
    return wanted.some((p) => hasPermission(have, p));
};

const ORG_WIDE_ROLES = ["superadmin", "systemadmin", "admin", "dpo"];
const SUPER_ROLES = ["superadmin", "systemadmin"];
const ADMIN_LEVEL_ROLES = ["superadmin", "systemadmin", "admin", "dpo"];

const roleList = (role) => [].concat(role ?? []).map((r) => String(r).trim().toLowerCase());

export const isOrgWideRole = (role) => roleList(role).some((r) => ORG_WIDE_ROLES.includes(r));
export const isOrgWideNow = () => isOrgWideRole(getSession()?.role);
export const isSuperNow = () => roleList(getSession()?.role).some((r) => SUPER_ROLES.includes(r));
export const isAdminLevelRoleName = (name) => ADMIN_LEVEL_ROLES.includes(String(name ?? "").trim().toLowerCase());
export const currentUserId = () => String(getSession()?.userId ?? "").toLowerCase();

export const assignableRoles = (roles) => (isSuperNow() ? roles : roles.filter((r) => !isAdminLevelRoleName(r.name)));

export const canAssignRoleName = (name) => isSuperNow() || !isAdminLevelRoleName(name);

export function useAccess() {
    return useMemo(() => {
        const list = sessionPermissions();
        const can = (permissions) => hasAnyPermission(list, permissions);
        return { permissions: list, can };
    }, []);
}