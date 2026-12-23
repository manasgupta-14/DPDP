import { useState } from "react";
import { Link } from "react-router-dom";
import { addEmployee } from "../../../api/users.js";
import { canAssignRoleName, isOrgWideNow } from "../../../auth/access.js";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { cleanPhoneInput, phoneSubmitError } from "../../../utils/phone.js";
import { only, isEmail, nameError, addErrors } from "../../../utils/validate.js";

const EMPTY = { name: "", email: "", phone: "", password: "", roleId: "", orgUnitId: "" };
const input = "mt-1.5 h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-focus/40";

export default function AddUserModal({ users, roles, units, rolesLoading, rolesError, onClose, onAdded }) {
    const [form, setForm] = useState(EMPTY);
    const [errors, setErrors] = useState({});
    const [apiError, setApiError] = useState("");
    const [saving, setSaving] = useState(false);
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

        onAdded(form.name.trim());
    };

    return (
        <Modal title="New user" onClose={onClose}>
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
                    <button type="button" onClick={onClose} disabled={saving} className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink-2 transition hover:bg-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">Cancel</button>
                    <button type="submit" disabled={saving || rolesLoading || roles.length === 0} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-60">
                        <Icon name="adduser" className="h-4 w-4" /> {saving ? "Adding..." : "Add user"}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
