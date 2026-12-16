import StatTile from "../../components/shared/StatTile.jsx";
import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { addEmployee, getOrganizationUsers, toggleUserStatus } from "../../api/users.js";
import { getRoleOptions } from "../../api/roles.js";
import { getOrgHierarchy } from "../../api/orgUnit.js";
import { isDataPrincipalRole, staffRoles } from "../../utils/roles.js";
import { flatten } from "../../utils/orgUnit.js";
import { usePermissions } from "../../auth/usePermissions.js";
import EditUserModal from "../../components/admin/users/EditUserModal.jsx";
import BranchHint from "../../components/shared/BranchHint.jsx";
import Icon from "../../components/shared/Icon.jsx";
import Modal from "../../components/shared/Modal.jsx";
import { toDate } from "../../utils/audit.js";
import { cleanPhoneInput, phoneSubmitError } from "../../utils/phone.js";
import { canAssignRoleName, canNow, currentUserId, isAdminLevelRoleName, isOrgWideNow } from "../../auth/access.js";
import { Avatar, Chip, SegTabs, StatusPill } from "../../components/shared/People.jsx";
import { actionBtn, dangerAct, okAct } from "../../components/shared/peopleUi.js";
import { only, isEmail, nameError, addErrors } from "../../utils/validate.js";

const EMPTY = { name: "", email: "", phone: "", password: "", roleId: "", orgUnitId: "" };
// Deactivate is offered for every staff role the backend allows. Admin-level roles (SuperAdmin, SystemAdmin, Admin, DPO)
// are refused by PATCH /api/User/toggle-status ("Admin accounts cannot be deactivated."), so they get no Deactivate button;
// if one of them is already inactive, Activate still works and is shown.
const input = "mt-1.5 h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-focus/40";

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
    const [form, setForm] = useState(EMPTY);
    const [errors, setErrors] = useState({});
    const [notice, setNotice] = useState("");
    const [apiError, setApiError] = useState("");
    const [saving, setSaving] = useState(false);
    const [adding, setAdding] = useState(false);
    const [status, setStatus] = useState("all");
    const [refreshing, setRefreshing] = useState(false);
    const me = currentUserId();

    const load = useCallback(async () => {
        const res = await getOrganizationUsers();
        if (res.ok) {
            setUsers([...res.data].sort((x, y) => (toDate(y.createdAt)?.getTime() ?? 0) - (toDate(x.createdAt)?.getTime() ?? 0)));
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
                setUsers([...res.data].sort((x, y) => (toDate(y.createdAt)?.getTime() ?? 0) - (toDate(x.createdAt)?.getTime() ?? 0)));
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

    // Without an org-wide role a user can only add people inside their own branch, so the unit is required.
    const unitRequired = !isOrgWideNow();

    const set = (k) => (e) => {
        setForm((f) => ({ ...f, [k]: e.target.value }));
        setErrors((current) => ({ ...current, [k]: undefined }));
    };

    const setPhone = (e) => {
        const { value, error } = cleanPhoneInput(e.target.value);
        setForm((f) => ({ ...f, phone: value }));
        setErrors((current) => ({ ...current, phone: error || undefined }));
    };
    const checkPhone = () => {
        if (!form.phone) return;
        const error = phoneSubmitError(form.phone);
        setErrors((current) => ({ ...current, phone: error || undefined }));
    };

    const onSubmit = async (e) => {
        e.preventDefault();
        setApiError("");
        const next = {};
        if (form.name.trim().length < 2) next.name = "Enter the full name.";
        if (!isEmail(form.email)) next.email = "Enter a valid email address.";
        const phoneError = phoneSubmitError(form.phone);
        if (phoneError) next.phone = phoneError;
        if (form.password.length < 8) next.password = "Password must be at least 8 characters.";
        if (!form.roleId) next.roleId = "Select a role for this user.";
        if (!roles.length) next.roleId = rolesError || "No roles are available yet. Create a role in Roles & permissions first.";
        if (unitRequired && !form.orgUnitId) next.orgUnitId = "Select an org unit within your branch.";
        if (users.some((u) => u.email.toLowerCase() === form.email.trim().toLowerCase())) next.email = "This email is already registered.";
        addErrors(next, { name: nameError(form.name) });
        setErrors(next);
        if (Object.keys(next).length) return;

        setSaving(true);
        const res = await addEmployee({ fullName: form.name, email: form.email, phoneNumber: form.phone, password: form.password, roleId: form.roleId, orgUnitId: form.orgUnitId });
        setSaving(false);
        if (!res.ok) {
            setApiError(res.error);
            return;
        }

        setForm(EMPTY);
        setAdding(false);
        setNotice(`${form.name.trim()} has been added.`);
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

    const renderActions = (u) => {
        if (!canEdit) return null;
        // Data principals are customers, not staff: they are edited from the Data principals page, not here.
        if (isDataPrincipalRole(u.role)) return <span className="text-xs text-muted">-</span>;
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
                <Modal title="New user" onClose={() => setAdding(false)}>
                    <form onSubmit={onSubmit} noValidate className="max-h-[88vh] space-y-4 overflow-y-auto rounded-2xl border border-line bg-surface p-5 sm:p-6">
                        <div>
                            <h2 className="pr-8 text-lg font-semibold">New user</h2>
                            <p className="mt-0.5 text-xs text-muted">Create a staff account and choose what they can access.</p>
                        </div>

                        <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
                            <label className="block text-sm font-medium text-ink-2">
                                Full name
                                <input value={form.name} onChange={only("name", set("name"))} placeholder="e.g. Priya Singh" autoComplete="off" className={input} />
                                {errors.name && <span className="mt-1 block text-xs text-bad-ink">{errors.name}</span>}
                            </label>

                            <label className="block text-sm font-medium text-ink-2">
                                Phone number
                                <input type="tel" inputMode="numeric" autoComplete="tel-national" value={form.phone} onChange={setPhone} onBlur={checkPhone} placeholder="9876543210" aria-invalid={!!errors.phone} className={input} />
                                {errors.phone && <span className="mt-1 block text-xs text-bad-ink">{errors.phone}</span>}
                            </label>

                            <label className="block text-sm font-medium text-ink-2">
                                Email
                                <input type="email" value={form.email} onChange={only("email", set("email"))} placeholder="name@company.com" autoComplete="off" className={input} />
                                {errors.email && <span className="mt-1 block text-xs text-bad-ink">{errors.email}</span>}
                            </label>

                            <label className="block text-sm font-medium text-ink-2">
                                Password
                                <input type="password" value={form.password} onChange={set("password")} placeholder="At least 8 characters" autoComplete="new-password" className={input} />
                                {errors.password && <span className="mt-1 block text-xs text-bad-ink">{errors.password}</span>}
                            </label>

                            <label className="block text-sm font-medium text-ink-2">
                                Assign role <span className="text-bad-ink">*</span>
                                <select value={form.roleId} onChange={set("roleId")} className={input} disabled={rolesLoading || roles.length === 0}>
                                    <option value="">{rolesLoading ? "Loading roles..." : "Select a role"}</option>
                                    {roles.map((role) => (
                                        <option key={role.id} value={role.id} disabled={!canAssignRoleName(role.name)}>{role.name}{canAssignRoleName(role.name) ? "" : " (super admin only)"}</option>
                                    ))}
                                </select>
                                {rolesError && <span role="alert" className="mt-1 block text-xs text-warn-ink">Could not load roles: {rolesError}</span>}
                                {!rolesLoading && !rolesError && roles.length === 0 && (
                                    <span className="mt-1 block text-xs text-warn-ink">No roles yet. <Link to="/dashboard/roles/new" className="font-semibold underline">Create a role</Link> first, then come back to add the user.</span>
                                )}
                                {errors.roleId && <span className="mt-1 block text-xs text-bad-ink">{errors.roleId}</span>}
                            </label>

                            <label className="block text-sm font-medium text-ink-2">
                                Org unit (branch){unitRequired && <span className="text-bad-ink"> *</span>}
                                <select value={form.orgUnitId} onChange={set("orgUnitId")} className={input} aria-invalid={!!errors.orgUnitId}>
                                    <option value="">{unitRequired ? "Select a unit" : "None"}</option>
                                    {units.map((u) => (
                                        <option key={u.id} value={u.id}>{`${"\u00A0\u00A0".repeat(u.depth - 1)}${u.name} (${u.kind})`}</option>
                                    ))}
                                </select>
                                {errors.orgUnitId && <span className="mt-1 block text-xs text-bad-ink">{errors.orgUnitId}</span>}
                            </label>
                        </div>
                        <p className="text-xs text-muted">The role controls which modules and actions this user can access. {unitRequired ? "A unit is required: users can only be added inside your own branch." : "The unit is optional. Only active units are listed."}</p>

                        {apiError && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad-ink">{apiError}</p>}

                        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                            <button type="button" onClick={() => setAdding(false)} disabled={saving} className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink-2 transition hover:bg-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">Cancel</button>
                            <button type="submit" disabled={saving || rolesLoading || roles.length === 0} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-60">
                                <Icon name="adduser" className="h-4 w-4" /> {saving ? "Adding..." : "Add user"}
                            </button>
                        </div>
                    </form>
                </Modal>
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
                            {shown.map((u) => (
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
                                    {shown.map((u) => (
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
                    </>
                )}
            </section>
        </div>
    );
}
