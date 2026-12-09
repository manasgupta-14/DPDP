import { useEffect, useRef, useState } from "react";
import { isDenied } from "../../../api/connector.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import { shortId } from "./helpers.js";
import { listDataPrincipals } from "../../../api/dataPrincipals.js";
import { field } from "../../shared/ui.js";

export const th = "px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted";
export const td = "px-3 py-3 text-sm text-ink-2";
export const lbl = "block text-sm font-medium text-ink-2";
export const errText = "mt-1 block text-xs text-bad-ink";

const TONES = {
    ok: "bg-ok/10 text-ok-ink ring-ok/25",
    warn: "bg-warn/10 text-warn-ink ring-warn/25",
    bad: "bg-bad/10 text-bad-ink ring-bad/25",
    info: "bg-brand/10 text-brand-ink ring-brand/25",
    muted: "bg-subtle text-ink-2 ring-line-strong",
};

export function Pill({ tone = "muted", children, title }) {
    return <span title={title} className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${TONES[tone] || TONES.muted}`}>{children}</span>;
}


// R1: a 403 shows one clean "Access denied" state (no raw error text, no retry that cannot succeed).
export function AccessDenied({ children, compact }) {
    return (
        <div role="alert" className={`mx-auto max-w-lg text-center ${compact ? "py-8" : "py-14"}`}>
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-warn-soft text-warn-ink"><Icon name="lock" className="h-6 w-6" /></span>
            <h3 className="mt-3 text-base font-bold text-ink">Access denied</h3>
            <p className="mt-1.5 text-sm text-ink-3">{children || "Your role does not include the permission needed for this section. Ask an administrator to add it in Roles & permissions."}</p>
        </div>
    );
}

// Shows the Access Denied state for a 403, a normal error alert (with optional Retry) for everything else.
export function ErrorState({ error, onRetry }) {
    if (!error) return null;
    if (isDenied(error)) return <div className="rounded-[12px] border border-warn/30 bg-warn-soft"><AccessDenied compact>{error.replace(/^Access denied\.\s*/, "")}</AccessDenied></div>;
    return <Alert action={onRetry ? <button type="button" onClick={onRetry} className="shrink-0 font-semibold underline">Retry</button> : null}>{error}</Alert>;
}

export const Shimmer = ({ rows = 4 }) => (
    <div className="space-y-2 p-4" aria-busy="true">{Array.from({ length: rows }, (_, i) => <div key={i} className="pg-shimmer h-10 rounded-lg" />)}</div>
);

export function Empty({ title, children }) {
    return (
        <div className="px-5 py-12 text-center">
            <p className="text-sm font-semibold text-ink">{title}</p>
            {children && <p className="mx-auto mt-1 max-w-lg text-sm text-ink-3">{children}</p>}
        </div>
    );
}

export function SourceSelect({ value, onChange, sources, disabled, allowAll, allLabel = "All data sources", placeholder = "Select a data source" }) {
    return (
        <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={field}>
            <option value="">{allowAll ? allLabel : placeholder}</option>
            {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
    );
}

// Search a data principal by name / reference / mobile / email and pick one. Emits { id, name, referenceId }.
export function PrincipalPicker({ value, onChange, disabled }) {
    const [q, setQ] = useState("");
    const [rows, setRows] = useState([]);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const timer = useRef(null);

    useEffect(() => {
        clearTimeout(timer.current);
        if (q.trim().length < 2) return undefined;
        let active = true;
        timer.current = setTimeout(async () => {
            setBusy(true);
            const res = await listDataPrincipals({ search: q.trim(), page: 1, pageSize: 8 });
            if (!active) return;
            setBusy(false);
            if (!res.ok) { setErr(res.error); setRows([]); } else { setErr(""); setRows(res.data.rows); }
        }, 350);
        return () => { active = false; clearTimeout(timer.current); };
    }, [q]);

    if (value) {
        return (
            <div className="mt-1.5 flex items-center justify-between gap-3 rounded-[10px] border border-line bg-subtle px-3.5 py-2.5 text-sm">
                <span className="min-w-0 truncate"><span className="font-semibold text-ink">{value.name || "Unnamed"}</span> <span className="font-mono text-xs text-muted">{value.referenceId || shortId(value.id)}</span></span>
                {!disabled && <button type="button" onClick={() => { onChange(null); setQ(""); setRows([]); }} className="shrink-0 text-xs font-semibold text-brand-ink hover:underline">Change</button>}
            </div>
        );
    }
    return (
        <div className="relative">
            <input value={q} onChange={(e) => setQ(e.target.value)} disabled={disabled} placeholder="Search by name, reference ID, mobile or email" className={field} />
            {q.trim().length >= 2 && (
                <div className="mt-1 max-h-52 overflow-y-auto rounded-[10px] border border-line bg-surface shadow-sm">
                    {busy ? <p className="px-3.5 py-2.5 text-xs text-muted">Searching...</p>
                        : err ? <p className="px-3.5 py-2.5 text-xs text-bad-ink">{err}</p>
                        : rows.length === 0 ? <p className="px-3.5 py-2.5 text-xs text-muted">No data principal found.</p>
                        : rows.map((r) => (
                            <button key={r.id} type="button" onClick={() => onChange({ id: r.id, name: r.name, referenceId: r.referenceId })} className="block w-full px-3.5 py-2 text-left text-sm hover:bg-soft">
                                <span className="font-medium text-ink">{r.name || "Unnamed"}</span> <span className="font-mono text-xs text-muted">{r.referenceId}</span>
                                {(r.mobile || r.email) && <span className="block text-xs text-muted">{r.mobile || r.email}</span>}
                            </button>
                        ))}
                </div>
            )}
        </div>
    );
}
