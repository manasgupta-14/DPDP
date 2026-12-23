import StatTile from "../../components/shared/StatTile.jsx";
import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { getOrganizationUsers, toggleUserStatus } from "../../api/users.js";
import { getRoleOptions } from "../../api/roles.js";
import { getOrgHierarchy } from "../../api/orgUnit.js";
import { isDataPrincipalRole, staffRoles } from "../../utils/roles.js";
import { flatten } from "../../utils/orgUnit.js";
import { usePermissions } from "../../auth/usePermissions.js";
import EditUserModal from "../../components/admin/users/EditUserModal.jsx";
import BranchHint from "../../components/shared/BranchHint.jsx";
import Icon from "../../components/shared/Icon.jsx";
import AddUserModal from "../../components/admin/users/AddUserModal.jsx";
import { toDate } from "../../utils/audit.js";
import { canNow, currentUserId, isAdminLevelRoleName } from "../../auth/access.js";
import { Avatar, Chip, SegTabs, StatusPill } from "../../components/shared/People.jsx";
import { actionBtn, dangerAct, okAct } from "../../components/shared/peopleUi.js";

const PAGE_SIZE = 50;

export default function AddUsers() {
    const { query } = useOutletContext() || { query: "" };
    const { can } = usePermissions();
    const canEdit = can("Users.Edit");
    const [editing, setEditing] = useState(null);
    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);
    const [units, setUnits] = useState([]);
    const [rolesLoading, setRolesLoading] = useState(true);
    const [rolesError, setRolesError] = useState("");
    const [loading, setLoading] = useState(true);
    const [listError, setListError] = useState("");
    const [busyId, setBusyId] = useState(null);
    const [notice, setNotice] = useState("");
    const [adding, setAdding] = useState(false);
    const [status, setStatus] = useState("all");
    const [refreshing, setRefreshing] = useState(false);
    const me = currentUserId();

    const load = useCallback(async () => {
        const res = await getOrganizationUsers();
        if (res.ok) {
            setUsers(res.data.filter((u) => !isDataPrincipalRole(u.role)).sort((x, y) => (toDate(y.createdAt)?.getTime() ?? 0) - (toDate(x.createdAt)?.getTime() ?? 0)));
            setListError("");
        } else {
            setListError(res.error);
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        let active = true;
        getOrganizationUsers().then((res) => {
            if (!active) return;
            if (res.ok) {
                setUsers(res.data.filter((u) => !isDataPrincipalRole(u.role)).sort((x, y) => (toDate(y.createdAt)?.getTime() ?? 0) - (toDate(x.createdAt)?.getTime() ?? 0)));
                setListError("");
            } else {
                setListError(res.error);
            }
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        let active = true;
        getRoleOptions().then((res) => {
            if (!active) return;
            if (res.ok) {
                setRoles(staffRoles(res.data));
                setRolesError("");
            } else {
                setRoles([]);
                setRolesError(res.error || "Could not load roles.");
            }
            setRolesLoading(false);
        });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        let active = true;
        getOrgHierarchy().then((res) => {
            if (active && res.ok) setUnits(flatten(res.data).filter((u) => u.active));
        });
        return () => { active = false; };
    }, []);

    const onAdded = (name) => {
        setAdding(false);
        setNotice(`${name} has been added.`);
        setTimeout(() => setNotice(""), 4000);
        load();
    };

    const toggle = async (u) => {
        if (u.active && !window.confirm(`Deactivate ${u.name}? They will not be able to sign in until you activate them again.`)) return;
        setBusyId(u.id);
        setListError("");
        const res = await toggleUserStatus(u.id);
        setBusyId(null);
        if (!res.ok) {
            setListError(res.error);
            return;
        }
        setNotice(u.active ? `${u.name} was deactivated and can no longer sign in.` : `${u.name} was activated.`);
        setTimeout(() => setNotice(""), 4000);
        load();
    };

    const refresh = async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    const onEdited = (message, saved) => {
        if (saved) {
            const newRole = roles.find((r) => String(r.id) === String(saved.roleId));
            setUsers((list) => list.map((u) => (u.id === saved.id
                ? { ...u, name: saved.name || u.name, email: saved.email || u.email, phone: saved.phone ?? u.phone, roleId: saved.roleId || u.roleId, role: newRole?.name ?? u.role }
                : u)));
        }
        setEditing(null);
        setNotice(message);
        setTimeout(() => setNotice(""), 4000);
        load();
    };

    const counts = {
        all: users.length,
        active: users.filter((u) => u.active).length,
        disabled: users.filter((u) => !u.active).length,
    };
    const q = String(query || "").trim().toLowerCase();
    const shown = users.filter((u) => {
        if (status === "active" && !u.active) return false;
        if (status === "disabled" && u.active) return false;
        return !q || `${u.name} ${u.email} ${u.phone} ${u.role} ${u.orgUnitName}`.toLowerCase().includes(q);
    });

    const filterKey = `${status}|${q}`;
    const [pager, setPager] = useState({ key: "", page: 1 });
    const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
    const page = Math.min(pager.key === filterKey ? pager.page : 1, pages);
    const visible = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const goTo = (next) => setPager({ key: filterKey, page: next });

    const renderActions = (u) => {
        if (!canEdit) return null;
        const busy = busyId === u.id;
        return (
            <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" disabled={busy} onClick={() => setEditing(u)} className={actionBtn}>Edit</button>
                {u.active && isAdminLevelRoleName(u.role) ? (
                    <span className="text-xs text-muted" title="The server does not allow deactivating admin-level accounts.">Protected</span>
                ) : (
                    <button
                        type="button"
                        disabled={busy || u.id.toLowerCase() === me}
                        onClick={() => toggle(u)}
                        title={u.id.toLowerCase() === me ? "You cannot change your own account." : undefined}
                        className={u.active ? dangerAct : okAct}
                    >
                        {busy ? "Saving..." : u.active ? "Deactivate" : "Activate"}
                    </button>
                )}
            </div>
        );
    };

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">Users</h1>
                    <p className="mt-1.5 max-w-2xl text-[15px] text-ink-3">Add employees to your organisation&apos;s Kavach workspace and manage their access.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    <button type="button" onClick={refresh} disabled={refreshing || loading} className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink-2 transition hover:bg-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60">
                        <Icon name="refresh" className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                        {refreshing ? "Refreshing..." : "Refresh"}
                    </button>
                    {canNow(["Users.Create"]) && <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                        <Icon name="adduser" className="h-4 w-4" /> Add user
                    </button>}
                </div>
            </header>

            {notice && <p role="status" className="rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm font-medium text-ok-ink">{notice}</p>}
            {listError && <p role="alert" className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-sm text-bad-ink">{listError}</p>}

            {!loading && users.length > 0 && (
                <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatTile label="All users" value={counts.all} total={counts.all} icon="users" tone="info" hint="In your organisation" />
                    <StatTile label="Active" value={counts.active} total={counts.all} icon="check" tone="ok" colorValue hint="Can sign in" />
                    <StatTile label="Disabled" value={counts.disabled} total={counts.all} icon="lock" tone="bad" colorValue hint="Cannot sign in" />
                    <StatTile label="Roles in use" value={new Set(users.map((u) => u.role).filter(Boolean)).size} icon="key" tone="violet" hint="Distinct roles assigned" />
                </section>
            )}

            {adding && (
                <AddUserModal users={users} roles={roles} units={units} rolesLoading={rolesLoading} rolesError={rolesError} onClose={() => setAdding(false)} onAdded={onAdded} />
            )}

            {editing && (
                <EditUserModal
                    user={editing}
                    users={users}
                    roles={roles}
                    units={units}
                    rolesLoading={rolesLoading}
                    rolesError={rolesError}
                    onClose={() => setEditing(null)}
                    onSaved={onEdited}
                />
            )}

            <section className="overflow-hidden rounded-2xl border border-line bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
                    <div>
                        <h2 className="text-lg font-semibold">People in your organisation</h2>
                        <p className="text-xs text-muted">Live from the server.{canEdit ? " Use Edit to update details or role. Deactivate is available for all staff roles except admin-level accounts (SuperAdmin, SystemAdmin, Admin, DPO), which the server protects." : ""}</p>
                    </div>
                    <SegTabs
                        label="Filter users by status"
                        value={status}
                        onChange={setStatus}
                        options={[
                            { value: "all", label: "All", count: counts.all },
                            { value: "active", label: "Active", count: counts.active },
                            { value: "disabled", label: "Disabled", count: counts.disabled },
                        ]}
                    />
                </div>

                {loading ? (
                    <div className="space-y-3 p-5" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="pg-shimmer h-12 rounded-lg" />)}</div>
                ) : shown.length === 0 ? (
                    <div className="px-5 py-12 text-center text-sm text-muted">
                        <p>{users.length ? "No users match your search or filter." : "No users yet. Use \"Add user\" to add the first one."}</p>
                        {!users.length && !listError && <BranchHint className="mt-2 text-xs" />}
                    </div>
                ) : (
                    <>
                        <ul className="divide-y divide-line md:hidden" aria-label="Users">
                            {visible.map((u) => (
                                <li key={u.id} className="space-y-3 px-4 py-4">
                                    <div className="flex items-start gap-3">
                                        <Avatar name={u.name} dim={!u.active} />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-semibold text-ink">{u.name}</p>
                                            <p className="truncate text-xs text-muted">{u.email}</p>
                                            {u.phone && <p className="text-xs text-muted">{u.phone}</p>}
                                        </div>
                                        <StatusPill active={u.active} inactiveLabel="Disabled" />
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Chip icon={<Icon name="key" className="h-3 w-3" />}>{u.role || "No role"}</Chip>
                                        <Chip icon={<Icon name="building" className="h-3 w-3" />}>{u.orgUnitName || "No unit"}</Chip>
                                        <Chip icon={<Icon name="calendar" className="h-3 w-3" />}>{toDate(u.createdAt)?.toLocaleDateString(undefined, { dateStyle: "medium" }) ?? "-"}</Chip>
                                    </div>
                                    {renderActions(u)}
                                </li>
                            ))}
                        </ul>

                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full min-w-[820px] text-left text-sm">
                                <thead className="bg-soft text-xs uppercase tracking-wide text-muted">
                                    <tr>
                                        <th className="px-6 py-3 font-semibold">Name</th>
                                        <th className="px-3 py-3 font-semibold">Role</th>
                                        <th className="px-3 py-3 font-semibold">Org unit</th>
                                        <th className="px-3 py-3 font-semibold">Added</th>
                                        <th className="px-3 py-3 font-semibold">Status</th>
                                        {canEdit && <th className="px-6 py-3 font-semibold">Actions</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {visible.map((u) => (
                                        <tr key={u.id} className="transition hover:bg-soft">
                                            <td className="px-6 py-3">
                                                <div className="flex items-center gap-3">
                                                    <Avatar name={u.name} dim={!u.active} />
                                                    <div className="min-w-0">
                                                        <p className="truncate font-medium text-ink">{u.name}</p>
                                                        <p className="max-w-[260px] truncate text-xs text-muted">{u.email}{u.phone ? ` · ${u.phone}` : ""}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-3 py-3 text-ink-2">{u.role || <span className="text-muted">-</span>}</td>
                                            <td className="px-3 py-3 text-ink-2">{u.orgUnitName || <span className="text-muted">-</span>}</td>
                                            <td className="whitespace-nowrap px-3 py-3 text-ink-3">{toDate(u.createdAt)?.toLocaleDateString(undefined, { dateStyle: "medium" }) ?? "-"}</td>
                                            <td className="px-3 py-3"><StatusPill active={u.active} inactiveLabel="Disabled" /></td>
                                            {canEdit && <td className="px-6 py-3">{renderActions(u)}</td>}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {pages > 1 && (
                            <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-muted sm:px-6">
                                <span>Page {page} of {pages} ({shown.length} users)</span>
                                <div className="flex gap-2">
                                    <button type="button" disabled={page === 1} onClick={() => goTo(page - 1)} className={actionBtn}>Previous</button>
                                    <button type="button" disabled={page === pages} onClick={() => goTo(page + 1)} className={actionBtn}>Next</button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </section>
        </div>
    );
}
