import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addDataPrincipal, deleteDataPrincipal, get360View, getDataPrincipalCount, getDataPrincipals, updateDataPrincipal } from "../../api/dataPrincipal.js";
import Alert from "../../components/shared/Alert.jsx";
import Icon from "../../components/shared/Icon.jsx";
import Modal from "../../components/shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn } from "../../components/shared/ui.js";
import { formatDate } from "../../utils/breach.js";
import { canNow, isOrgWideNow } from "../../auth/access.js";
import { getSession } from "../../auth/authStore.js";
import { getOrgHierarchy } from "../../api/orgUnit.js";
import { flatten, kindTone } from "../../utils/orgUnit.js";
import BranchHint from "../../components/shared/BranchHint.jsx";
import NewTag from "../../components/shared/NewTag.jsx";
import { markSeen, useNewItems } from "../../utils/newItems.js";
import { toDate, toTime } from "../../utils/audit.js";
import { formatWhen } from "../../utils/bulkImport.js";
import { cleanPhoneInput, phoneSubmitError } from "../../utils/phone.js";
import { GUARDIAN_CLASSES, allowedClassValues, classDobError, classDobHint, classForDob } from "../../utils/dataPrincipals.js";
import { only, isEmail, nameError, addErrors } from "../../utils/validate.js";

const PAGE_SIZE = 10;
const CLASSES = [
    ["", "All classes"],
    ["adult", "Adult"],
    ["child", "Child"],
    ["person_with_disability", "Person with disability"],
];
const classLabel = (c) => CLASSES.find(([v]) => v === String(c).toLowerCase())?.[1] ?? (c || "-");
const LOCALES = { "en-IN": "English", "hi-IN": "Hindi", "mr-IN": "Marathi" };
const NEW_CONSENT_DAYS = 7;
const th = "px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted";
const td = "px-3 py-3 text-sm text-ink-2";

const CLASS_TONE = { adult: "brand", child: "amber", person_with_disability: "violet" };
const initials = (name) => {
    const parts = String(name || "").replace(/[^\p{L}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
};
const dateParts = (v) => {
    const d = toDate(v);
    if (!d) return null;
    return {
        date: d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" }),
        time: d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
    };
};

function Pill({ tone = "slate", children }) {
    const tones = {
        brand: "bg-brand-soft text-brand-ink ring-brand/20",
        violet: "bg-violet/10 text-violet-ink ring-violet/25",
        slate: "bg-subtle text-ink-2 ring-line-strong",
        green: "bg-ok/10 text-ok-ink ring-ok/25",
        amber: "bg-warn/10 text-warn-ink ring-warn/25",
        red: "bg-bad/10 text-bad-ink ring-bad/25",
    };
    return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${tones[tone]}`}>{children}</span>;
}

function Section({ title, count, children }) {
    return (
        <section>
            <h3 className="text-sm font-semibold">{title}{count !== undefined && <span className="ml-1 font-normal text-muted">({count})</span>}</h3>
            <div className="mt-2">{children}</div>
        </section>
    );
}

function View360({ principal, onClose }) {
    const [state, setState] = useState({ loading: true, data: null, error: "" });
    const navigate = useNavigate();
    const { isNew, isUnseen } = useNewItems();

    useEffect(() => {
        let active = true;
        get360View(principal.id).then((res) => {
            if (active) setState({ loading: false, data: res.ok ? res.data : null, error: res.ok ? "" : res.error });
        });
        return () => {
            active = false;
        };
    }, [principal.id]);

    const d = state.data;
    const requests = useMemo(
        () => [...(d?.requests ?? [])].sort((a, b) => toTime(b.raisedOn) - toTime(a.raisedOn) || String(b.reference).localeCompare(String(a.reference))),
        [d],
    );
    const [openConsent, setOpenConsent] = useState(null);
    const [openedAt] = useState(() => Date.now());
    const consents = useMemo(
        () => [...(d?.consents ?? [])]
            .map((c) => ({ ...c, key: `${principal.id}|${c.purpose}|${c.grantedOn ?? ""}` }))
            .sort((a, b) => toTime(b.grantedOn) - toTime(a.grantedOn) || String(a.purpose).localeCompare(String(b.purpose))),
        [d, principal.id],
    );
    const isNewConsent = (c) => {
        const t = toTime(c.grantedOn);
        return t > 0 && openedAt - t <= NEW_CONSENT_DAYS * 86400000 && isUnseen("consent", c.key);
    };
    const toggleConsent = (c) => {
        markSeen("consent", c.key);
        setOpenConsent((cur) => (cur === c.key ? null : c.key));
    };
    const openRequest = (r) => {
        markSeen("rights", r.id);
        navigate(`/dashboard/rights-requests/${encodeURIComponent(r.id)}`);
    };
    const empty = (text) => <p className="rounded-xl bg-soft px-3 py-3 text-sm text-muted ring-1 ring-line">{text}</p>;

    return (
        <Modal title="360° view" onClose={onClose}>
            <div className="max-h-[88vh] space-y-5 overflow-y-auto rounded-2xl border border-line bg-surface p-5 text-ink shadow-xl sm:p-6">
                <div className="pr-8">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">Data principal · 360° view</p>
                    <h2 className="mt-1 text-lg font-semibold">{d?.record.name || principal.name || principal.referenceId}</h2>
                    <p className="text-sm text-ink-3">{d?.record.referenceId || principal.referenceId}</p>
                </div>

                {state.loading ? (
                    <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-12 pg-shimmer rounded-xl" />)}</div>
                ) : state.error ? (
                    <Alert>{state.error}</Alert>
                ) : (
                    <>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            {[
                                ["Class", classLabel(d.record.class)],
                                ["Status", d.record.status || "-"],
                                ["Language", LOCALES[d.record.language] || d.record.language || "-"],
                                ["Registered", formatDate(d.record.registered)],
                            ].map(([k, v]) => (
                                <div key={k} className="rounded-xl bg-soft p-3 ring-1 ring-line">
                                    <p className="text-xs text-muted">{k}</p>
                                    <p className="mt-0.5 text-sm font-semibold">{v}</p>
                                </div>
                            ))}
                        </div>

                        <Section title="Identifiers" count={d.identifiers.length}>
                            {d.identifiers.length === 0 ? empty("No identifiers recorded.") : (
                                <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                                    {d.identifiers.map((i, n) => (
                                        <li key={`${i.kind}-${n}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                                            <span><span className="font-medium">{i.kind}</span> <span className="ml-2 font-mono text-ink-3">{i.value}</span></span>
                                            <span className="flex gap-1.5">
                                                {i.primary && <Pill>Primary</Pill>}
                                                {i.verified ? <Pill tone="green">Verified</Pill> : <Pill tone="amber">Not verified</Pill>}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Section>

                        <Section title="Rights requests" count={requests.length}>
                            {requests.length === 0 ? empty("No rights requests raised.") : (
                                <div className="overflow-x-auto rounded-xl ring-1 ring-line">
                                    <table className="w-full min-w-[520px]">
                                        <thead className="bg-soft"><tr><th className={th}>Reference</th><th className={th}>Right</th><th className={th}>Status</th><th className={th}>Raised</th><th className={th}>Deadline</th></tr></thead>
                                        <tbody className="divide-y divide-line">
                                            {requests.map((r) => (
                                                <tr
                                                    key={r.id}
                                                    tabIndex={0}
                                                    role="link"
                                                    onClick={() => openRequest(r)}
                                                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openRequest(r); } }}
                                                    className={`cursor-pointer hover:bg-soft focus:bg-soft focus:outline-none ${isNew("rights", r.id) ? "kv-new-row" : ""}`}
                                                >
                                                    <td className={`${td} font-mono text-xs`}>{r.reference}</td>
                                                    <td className={td}>{r.right}</td>
                                                    <td className={td}><span className="inline-flex items-center gap-2"><Pill>{r.status}</Pill><NewTag show={isNew("rights", r.id)} /></span></td>
                                                    <td className={td}>{formatWhen(r.raisedOn)}</td>
                                                    <td className={td}>{formatDate(r.deadline)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </Section>

                        <Section title="Active consents" count={consents.length}>
                            {consents.length === 0 ? empty("No active consents.") : (
                                <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                                    {consents.map((c) => (
                                        <li key={c.key} className={isNewConsent(c) ? "kv-new-row" : ""}>
                                            <button
                                                type="button"
                                                onClick={() => toggleConsent(c)}
                                                aria-expanded={openConsent === c.key}
                                                className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left text-sm focus:outline-none"
                                            >
                                                <span className="inline-flex items-center gap-2 font-medium">{c.purpose}<NewTag show={isNewConsent(c)} /></span>
                                                <span className="flex items-center gap-2 text-xs text-muted">{formatWhen(c.grantedOn)} <Pill tone="green">{c.status}</Pill></span>
                                            </button>
                                            {openConsent === c.key && (
                                                <dl className="grid gap-x-6 gap-y-1 bg-soft px-3 py-2.5 text-xs sm:grid-cols-3">
                                                    <div><dt className="text-muted">Purpose</dt><dd className="font-medium">{c.purpose || "-"}</dd></div>
                                                    <div><dt className="text-muted">Granted on</dt><dd className="font-medium">{formatWhen(c.grantedOn)}</dd></div>
                                                    <div><dt className="text-muted">Status</dt><dd className="font-medium">{c.status || "-"}</dd></div>
                                                </dl>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Section>
                        <p className="text-xs text-muted">Personal details are partly hidden for privacy.</p>
                    </>
                )}
            </div>
        </Modal>
    );
}

// The backend puts every new customer into the signed-in person's own org unit (taken from the signed-in session),
// so this shows which unit that is. Nothing here is sent to the server.
function useMyUnit() {
    const [unitId] = useState(() => {
        const raw = String(getSession()?.orgUnitId ?? "").trim();
        return !raw || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(raw) ? "" : raw;
    });
    const [unit, setUnit] = useState(null);
    const [loaded, setLoaded] = useState(!unitId);
    useEffect(() => {
        if (!unitId) return undefined;
        let active = true;
        getOrgHierarchy().then((res) => {
            if (!active) return;
            setUnit(res.ok ? flatten(res.data).find((u) => u.id.toLowerCase() === unitId.toLowerCase()) || null : null);
            setLoaded(true);
        });
        return () => {
            active = false;
        };
    }, [unitId]);
    return { loading: !loaded, unitId, unit };
}

function UnitNote({ mine }) {
    return (
        <div className="rounded-xl bg-soft p-3.5 ring-1 ring-line">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Organisation unit</p>
            {mine.loading ? (
                <div className="pg-shimmer mt-2 h-5 w-48 rounded" />
            ) : mine.unitId ? (
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-ink">
                    {mine.unit && <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${kindTone(mine.unit.kind)}`}>{mine.unit.kind}</span>}
                    {mine.unit ? mine.unit.name : "Your assigned unit"}
                    {mine.unit?.code && <span className="font-mono text-xs font-normal text-muted">{mine.unit.code}</span>}
                </p>
            ) : (
                <p className="mt-1.5 text-sm font-semibold text-warn-ink">Not assigned to any unit</p>
            )}
            <p className="mt-1.5 text-xs text-ink-3">
                {mine.unitId
                    ? "This customer is added to your unit and is counted under it in the Organisation hierarchy."
                    : "You are not assigned to an org unit, so this customer will be saved without one and will not be counted under any unit. Ask an admin to assign you to a unit (Staff → Change unit, or Users → Edit), then sign in again."}
            </p>
        </div>
    );
}

const RULE_OF = { fullName: "name", mobile: "mobile", email: "email", consumerNo: "reference" };
const EMPTY = { fullName: "", mobile: "", email: "", consumerNo: "", dateOfBirth: "", class: "adult", preferredLocale: "en-IN", password: "", confirm: "" };

function AddForm({ onClose, onAdded, editing = null }) {
    const isEdit = !!editing;
    const [form, setForm] = useState(() =>
        isEdit
            ? { ...EMPTY, class: String(editing.class || "adult").toLowerCase(), preferredLocale: editing.locale || "en-IN" }
            : EMPTY,
    );
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const mine = useMyUnit();
    const [units, setUnits] = useState([]);
    const [unitsLoading, setUnitsLoading] = useState(true);
    const [orgUnitId, setOrgUnitId] = useState(editing?.orgUnitId || "");
    const organizationName = String(getSession()?.organizationName ?? "");
    useEffect(() => {
        let active = true;
        getOrgHierarchy().then((res) => {
            if (!active) return;
            setUnits(res.ok ? flatten(res.data).filter((u) => u.active) : []);
            setUnitsLoading(false);
        });
        return () => { active = false; };
    }, [isEdit]);
    const set = (k) => (e) => {
        setForm((f) => ({ ...f, [k]: e.target.value }));
        setErrors((er) => ({ ...er, [k]: undefined }));
    };
    const setMobile = (e) => {
        const { value, error } = cleanPhoneInput(e.target.value);
        setForm((f) => ({ ...f, mobile: value }));
        setErrors((er) => ({ ...er, mobile: error || undefined }));
    };
    const checkMobile = () => {
        if (!form.mobile) return;
        const error = phoneSubmitError(form.mobile, { required: false });
        setErrors((er) => ({ ...er, mobile: error || undefined }));
    };
    const setDob = (e) => {
        const dateOfBirth = e.target.value;
        setForm((f) => ({ ...f, dateOfBirth, class: classForDob(dateOfBirth, f.class) }));
        setErrors((er) => ({ ...er, dateOfBirth: undefined, class: undefined }));
    };
    const classOptions = CLASSES.filter(([v]) => v && (allowedClassValues(form.dateOfBirth).includes(v) || (isEdit && !form.dateOfBirth)));

    const submit = async (e) => {
        e.preventDefault();
        const f = form;
        const found = {};
        if (!isEdit && !f.mobile.trim() && !f.email.trim()) found.mobile = "Enter a mobile number or an email.";
        const mobileError = phoneSubmitError(f.mobile, { required: false });
        if (mobileError) found.mobile = mobileError;
        if (f.email.trim() && !isEmail(f.email)) found.email = "Enter a valid email.";
        if (f.dateOfBirth && new Date(f.dateOfBirth) > new Date()) found.dateOfBirth = "Date of birth cannot be in the future.";
        else if (f.dateOfBirth || !isEdit) {
            const mismatch = classDobError(f.dateOfBirth, f.class);
            if (mismatch) found.class = mismatch;
        }
        if (!isEdit && (f.password || f.confirm)) {
            if (!f.email.trim()) found.email = "Email is required so this person can sign in.";
            if (f.password.length < 8) found.password = "Use at least 8 characters.";
            else if (f.password !== f.confirm) found.confirm = "Passwords do not match.";
        }
        addErrors(found, { fullName: nameError(f.fullName, "full name", { required: false }) });
        setErrors(found);
        if (Object.keys(found).length) return;
        setBusy(true);
        setError("");
        const res = isEdit ? await updateDataPrincipal(editing.id, { ...f, orgUnitId }) : await addDataPrincipal({ ...f, orgUnitId });
        setBusy(false);
        if (!res.ok) return setError(res.error);
        const target = units.find((u) => u.id === orgUnitId) || mine.unit;
        onAdded(isEdit ? `Data principal ${editing.referenceId} updated.${orgUnitId !== (editing.orgUnitId || "") ? " Branch change is sent to the server, but the server must support OrgUnitId updates for it to be saved." : ""}` : `Data principal added${target ? ` to ${target.name}` : ""}. Reference ID: ${res.data.referenceId}`);
    };

    const keep = (masked) => (isEdit ? { placeholder: masked ? `Leave blank to keep ${masked}` : "Leave blank to keep current" } : {});
    const input = (k, label, props = {}) => (
        <label className="block text-sm font-medium text-ink-2">
            {label}
            <input value={form[k]} onChange={RULE_OF[k] ? only(RULE_OF[k], set(k)) : set(k)} disabled={busy} className={field} aria-invalid={!!errors[k]} {...props} />
            <span className="mt-1 block text-xs text-bad-ink">{errors[k]}</span>
        </label>
    );

    return (
        <Modal title={isEdit ? "Edit data principal" : "Add data principal"} onClose={() => !busy && onClose()}>
            <form onSubmit={submit} noValidate className={`${panel} max-h-[88vh] space-y-3 overflow-y-auto p-5 sm:p-6`}>
                <h2 className="pr-8 text-lg font-semibold">{isEdit ? "Edit data principal" : "Add data principal"}</h2>
                {isEdit && <p className="-mt-2 font-mono text-xs text-muted">{editing.referenceId}</p>}
                {isEdit && <section className="rounded-xl border border-line bg-soft p-3">
                    <p className="text-sm font-semibold text-ink">Current details (masked)</p>
                    <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
                        {[["Name", editing.name], ["Mobile", editing.mobile], ["Email", editing.email], ["Consumer no.", editing.consumerNo]].map(([k, v]) => (
                            <div key={k}><dt className="text-muted">{k}</dt><dd className="font-mono font-medium text-ink">{v || "-"}</dd></div>
                        ))}
                    </dl>
                    <p className="mt-2 text-xs text-muted">The server shows these details masked. Fill in only what you want to change; empty fields stay as they are.</p>
                </section>}
                {!isEdit && !unitsLoading && units.length === 0 && <UnitNote mine={mine} />}
                {(isEdit || unitsLoading || units.length > 0) && <section className="rounded-xl border border-line bg-soft p-3">
                    <p className="text-sm font-semibold text-ink">Organisation assignment</p>
                    <label className="mt-2 block text-sm font-medium text-ink-2">Organisation
                        <input value={organizationName || "Current organisation"} readOnly className={`${field} bg-subtle`} />
                    </label>
                    <label className="mt-3 block text-sm font-medium text-ink-2">Organisation unit / Branch
                        <select value={orgUnitId} onChange={(e) => setOrgUnitId(e.target.value)} disabled={busy || unitsLoading} className={field}>
                            <option value="">{isEdit ? "No unit assigned" : "My own unit (default)"}</option>
                            {units.map((u) => <option key={u.id} value={u.id}>{"— ".repeat(Math.max(0, u.depth - 1))}{u.name} ({u.kind})</option>)}
                        </select>
                    </label>
                    <p className="mt-1 text-xs text-muted">{isEdit ? "Pick a unit to move this customer to that branch." : "Default is your own unit. You can pick your unit or any unit below it; org-wide roles can pick any unit."}</p>
                </section>}
                <div className="grid gap-x-4 sm:grid-cols-2">
                    {input("fullName", "Full name", { maxLength: 150, ...keep(editing?.name) })}
                    {input("consumerNo", "Consumer number", { maxLength: 50, ...keep(editing?.consumerNo) })}
                    {input("mobile", "Mobile", { type: "tel", inputMode: "numeric", autoComplete: "off", placeholder: "10 digits", onChange: setMobile, onBlur: checkMobile, ...keep(editing?.mobile) })}
                    {input("email", "Email", { type: "email", maxLength: 100, ...keep(editing?.email) })}
                    {input("dateOfBirth", "Date of birth", { type: "date", max: new Date().toISOString().slice(0, 10), onChange: setDob })}
                    <label className="block text-sm font-medium text-ink-2">
                        Preferred language
                        <select value={form.preferredLocale} onChange={set("preferredLocale")} disabled={busy} className={field}>
                            {Object.entries(LOCALES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                    </label>
                </div>
                <div className="grid gap-x-4 sm:grid-cols-2">
                    <label className="block text-sm font-medium text-ink-2">
                        Class
                        <select value={form.class} onChange={set("class")} disabled={busy} className={field} aria-invalid={!!errors.class}>
                            {classOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                        <span className={`mt-1 block text-xs ${errors.class ? "text-bad-ink" : "text-muted"}`}>{errors.class || [isEdit && !form.dateOfBirth ? "" : classDobHint(form.dateOfBirth), GUARDIAN_CLASSES.includes(form.class) ? "Guardian consent will be required (DPDP rule)." : ""].filter(Boolean).join(" ")}</span>
                    </label>
                    {!isEdit && input("password", "Password", { type: "password", autoComplete: "new-password", placeholder: "At least 8 characters" })}
                    {!isEdit && input("confirm", "Confirm password", { type: "password", autoComplete: "new-password" })}
                </div>
                {!isEdit && <p className="text-xs text-muted">The customer always gets the Data Principal role.</p>}
                <p className="-mt-1 text-xs text-muted">
                    {isEdit
                        ? "Only the fields you fill in are changed. Passwords cannot be changed here."
                        : "Password is optional. Set it (with an email) so this person can sign in to the customer portal."}
                </p>
                <Alert>{error}</Alert>
                <div className="flex justify-end gap-2.5 pt-1">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="submit" disabled={busy} className={primaryBtn}>{busy ? (isEdit ? "Saving..." : "Adding...") : isEdit ? "Save changes" : "Add"}</button>
                </div>
            </form>
        </Modal>
    );
}

function DeleteConfirm({ principal, onClose, onDeleted }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const confirm = async () => {
        setBusy(true);
        setError("");
        const res = await deleteDataPrincipal(principal.id);
        setBusy(false);
        if (!res.ok) return setError(res.error);
        onDeleted(String(res.data?.message ?? res.data?.Message ?? `Data principal ${principal.referenceId} has been anonymised.`));
    };
    return (
        <Modal title="Anonymise data principal" onClose={() => !busy && onClose()}>
            <div className={`${panel} space-y-3 p-5 sm:p-6`}>
                <h2 className="pr-8 text-lg font-semibold">Anonymise data principal?</h2>
                <p className="text-sm text-ink-3">
                    <span className="font-semibold text-ink">{principal.name || principal.referenceId}</span> ({principal.referenceId}) will be anonymised under the Right to Erasure. Their name, mobile, email and login are scrambled permanently and this cannot be undone. The reference ID, consent and request history stay as audit proof. A record on legal hold cannot be anonymised.
                </p>
                <Alert>{error}</Alert>
                <div className="flex justify-end gap-2.5 pt-1">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="button" onClick={confirm} disabled={busy} className="rounded-xl bg-bad px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-bad-ink disabled:opacity-60">{busy ? "Anonymising..." : "Anonymise"}</button>
                </div>
            </div>
        </Modal>
    );
}

export default function DataPrincipals() {
    const [search, setSearch] = useState("");
    const [query, setQuery] = useState("");
    const [classType, setClassType] = useState("");
    const [page, setPage] = useState(1);
    const [state, setState] = useState({ loading: true, rows: [], total: 0, error: "" });
    const [refreshKey, setRefreshKey] = useState(0);
    const [viewing, setViewing] = useState(null);
    const [adding, setAdding] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [flash, setFlash] = useState("");
    const [orgTotal, setOrgTotal] = useState(null);

    useEffect(() => {
        let active = true;
        getDataPrincipalCount().then((res) => active && res.ok && setOrgTotal(res.data));
        return () => {
            active = false;
        };
    }, [refreshKey]);

    useEffect(() => {
        const t = setTimeout(() => {
            if (search === query) return;
            setState((s) => ({ ...s, loading: true }));
            setQuery(search);
            setPage(1);
        }, 400);
        return () => clearTimeout(t);
    }, [search, query]);

    useEffect(() => {
        let active = true;
        getDataPrincipals({ search: query, classType, page, pageSize: PAGE_SIZE }).then((res) => {
            if (!active) return;
            setState(res.ok ? { loading: false, rows: res.data.rows, total: res.data.total, error: "" } : { loading: false, rows: [], total: 0, error: res.error });
        });
        return () => {
            active = false;
        };
    }, [query, classType, page, refreshKey]);

    const refresh = useCallback(() => {
        setState((s) => ({ ...s, loading: true }));
        setRefreshKey((k) => k + 1);
    }, []);

    const pages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="flex flex-wrap items-center gap-3 text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">
                        Data principals
                        {orgTotal !== null && <span className="rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand-ink ring-1 ring-brand/20" title={isOrgWideNow() ? "Total data principals in your organisation" : "Total data principals in your branch"}>{orgTotal.toLocaleString()} total</span>}
                    </h1>
                    <p className="mt-1.5 max-w-3xl text-[15px] text-ink-3">Your customers whose personal data you hold. Open anyone to see their identifiers, rights requests and consents in one place.</p>
                </div>
                <div className="flex gap-2">
                    <button type="button" onClick={refresh} disabled={state.loading} className={ghostBtn}>
                        <Icon name="refresh" className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />
                        Refresh
                    </button>
                    {canNow(["DataPrincipal.Manage"]) && <button type="button" onClick={() => { setFlash(""); setAdding(true); }} className={primaryBtn}>+ Add data principal</button>}
                </div>
            </header>

            {flash && <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}

            <div className={`${panel} grid gap-3 p-4 sm:grid-cols-[1fr_220px]`} role="search">
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email, mobile or reference" aria-label="Search" className={`${field} mt-0`} />
                <select value={classType} onChange={(e) => { setClassType(e.target.value); setPage(1); setState((s) => ({ ...s, loading: true })); }} aria-label="Class" className={`${field} mt-0`}>
                    {CLASSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
            </div>

            {state.error && <Alert action={<button type="button" onClick={refresh} className="shrink-0 font-semibold underline">Retry</button>}>{state.error}</Alert>}

            <div className={`${panel} overflow-hidden`}>
                {state.loading ? (
                    <div className="space-y-2 p-4" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="h-10 pg-shimmer rounded" />)}</div>
                ) : state.rows.length === 0 ? (
                    <div className="px-5 py-12 text-center text-sm text-ink-3">
                        <p>{query || classType ? "No data principals match these filters." : "No data principals yet. Add one, or import a CSV from Bulk import."}</p>
                        {!query && !classType && <BranchHint className="mt-2 text-xs" />}
                    </div>
                ) : (
                    <>
                        <ul className="divide-y divide-line md:hidden" aria-label="Data principals">
                            {state.rows.map((r) => {
                                const added = dateParts(r.createdAt);
                                return (
                                    <li key={r.id} className="space-y-3 px-4 py-4">
                                        <div className="flex items-start gap-3">
                                            <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-ink ring-1 ring-brand/20">{initials(r.name)}</span>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate font-semibold text-ink">{r.name || "-"}</p>
                                                <p className="font-mono text-[11px] text-muted">{r.referenceId}</p>
                                            </div>
                                            <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                                                <Pill tone={CLASS_TONE[String(r.class).toLowerCase()] || "slate"}>{classLabel(r.class)}</Pill>
                                                {r.guardian && <Pill tone="amber">Guardian</Pill>}
                                            </div>
                                        </div>
                                        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                                            <div className="min-w-0"><dt className="text-muted">Mobile</dt><dd className="truncate font-mono text-ink">{r.mobile || "-"}</dd></div>
                                            <div className="min-w-0"><dt className="text-muted">Email</dt><dd className="truncate font-mono text-ink" title={r.email || undefined}>{r.email || "No email"}</dd></div>
                                            <div><dt className="text-muted">Language</dt><dd className="text-ink">{LOCALES[r.locale] || r.locale || "-"}</dd></div>
                                            <div><dt className="text-muted">Added</dt><dd className="text-ink">{added ? `${added.date}, ${added.time}` : "-"}</dd></div>
                                        </dl>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <button type="button" onClick={() => setViewing(r)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-soft px-2.5 py-1.5 text-xs font-semibold text-brand-ink transition hover:bg-brand hover:text-white focus:outline-none focus-visible:ring-3 focus-visible:ring-focus/40">
                                                <Icon name="eye" className="h-3.5 w-3.5" />360° view
                                            </button>
                                            {canNow(["DataPrincipal.Manage"]) && <button type="button" onClick={() => { setFlash(""); setEditing(r); }} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-2 transition hover:bg-subtle hover:text-ink focus:outline-none focus-visible:ring-3 focus-visible:ring-focus/40">Edit</button>}
                                            {canNow(["DataPrincipal.Manage"]) && <button type="button" onClick={() => { setFlash(""); setDeleting(r); }} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-bad-ink transition hover:bg-bad-soft focus:outline-none focus-visible:ring-3 focus-visible:ring-bad/40">Anonymise</button>}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full min-w-[860px]">
                                <thead className="bg-soft">
                                    <tr><th className={`${th} pl-5`}>Principal</th><th className={th}>Contact</th><th className={th}>Class</th><th className={th}>Language</th><th className={th}>Added</th><th className={`${th} pr-5 text-right`}>Actions</th></tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {state.rows.map((r) => {
                                        const added = dateParts(r.createdAt);
                                        return (
                                            <tr key={r.id} className="transition-colors hover:bg-soft">
                                                <td className={`${td} pl-5`}>
                                                    <div className="flex items-center gap-3">
                                                        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-ink ring-1 ring-brand/20">{initials(r.name)}</span>
                                                        <div className="min-w-0">
                                                            <p className="truncate font-semibold text-ink">{r.name || "-"}</p>
                                                            <p className="whitespace-nowrap font-mono text-[11px] text-muted">{r.referenceId}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className={td}>
                                                    <p className="whitespace-nowrap font-mono text-xs text-ink">{r.mobile || "-"}</p>
                                                    <p className="mt-0.5 max-w-[220px] truncate font-mono text-[11px] text-muted" title={r.email || undefined}>{r.email || "No email"}</p>
                                                </td>
                                                <td className={td}>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <Pill tone={CLASS_TONE[String(r.class).toLowerCase()] || "slate"}>{classLabel(r.class)}</Pill>
                                                        {r.guardian && <Pill tone="amber">Guardian</Pill>}
                                                    </div>
                                                </td>
                                                <td className={`${td} whitespace-nowrap`}>{LOCALES[r.locale] || r.locale || "-"}</td>
                                                <td className={`${td} whitespace-nowrap`}>
                                                    {added ? (
                                                        <>
                                                            <p className="font-medium text-ink">{added.date}</p>
                                                            <p className="mt-0.5 text-[11px] text-muted">{added.time}</p>
                                                        </>
                                                    ) : "-"}
                                                </td>
                                                <td className={`${td} pr-5`}>
                                                    <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                                                        <button type="button" onClick={() => setViewing(r)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-soft px-2.5 py-1.5 text-xs font-semibold text-brand-ink transition hover:bg-brand hover:text-white focus:outline-none focus-visible:ring-3 focus-visible:ring-focus/40">
                                                            <Icon name="eye" className="h-3.5 w-3.5" />360° view
                                                        </button>
                                                        {canNow(["DataPrincipal.Manage"]) && <button type="button" onClick={() => { setFlash(""); setEditing(r); }} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-2 transition hover:bg-subtle hover:text-ink focus:outline-none focus-visible:ring-3 focus-visible:ring-focus/40">Edit</button>}
                                                        {canNow(["DataPrincipal.Manage"]) && <button type="button" onClick={() => { setFlash(""); setDeleting(r); }} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-bad-ink transition hover:bg-bad-soft focus:outline-none focus-visible:ring-3 focus-visible:ring-bad/40">Anonymise</button>}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>

            {!state.loading && state.total > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-3">
                    <p>{state.total} total · Page {page} of {pages}</p>
                    {pages > 1 && (
                        <div className="flex gap-2">
                            <button type="button" onClick={() => { setPage((p) => p - 1); setState((s) => ({ ...s, loading: true })); }} disabled={page <= 1} className={ghostBtn}>Previous</button>
                            <button type="button" onClick={() => { setPage((p) => p + 1); setState((s) => ({ ...s, loading: true })); }} disabled={page >= pages} className={ghostBtn}>Next</button>
                        </div>
                    )}
                </div>
            )}

            {viewing && <View360 key={viewing.id} principal={viewing} onClose={() => setViewing(null)} />}
            {adding && <AddForm onClose={() => setAdding(false)} onAdded={(msg) => { setAdding(false); setFlash(msg); refresh(); }} />}
            {editing && <AddForm key={editing.id} editing={editing} onClose={() => setEditing(null)} onAdded={(msg) => { setEditing(null); setFlash(msg); refresh(); }} />}
            {deleting && <DeleteConfirm principal={deleting} onClose={() => setDeleting(null)} onDeleted={(msg) => { setDeleting(null); setFlash(msg); refresh(); }} />}
        </div>
    );
}