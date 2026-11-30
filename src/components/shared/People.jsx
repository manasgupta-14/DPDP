// Small building blocks shared by the Staff and Users screens.

import { initialsOf } from "./peopleUi.js";

export function Avatar({ name, dim = false }) {
    return (
        <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold ring-1 ${dim ? "bg-subtle text-muted ring-line-strong" : "bg-brand-soft text-brand-ink ring-brand/20"}`}>
            {initialsOf(name)}
        </span>
    );
}

export function StatusPill({ active, inactiveLabel = "Inactive" }) {
    return (
        <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${active ? "bg-ok/10 text-ok-ink ring-ok/25" : "bg-warn/10 text-warn-ink ring-warn/25"}`}>
            <i aria-hidden className={`h-1.5 w-1.5 rounded-full ${active ? "bg-ok" : "bg-warn"}`} />
            {active ? "Active" : inactiveLabel}
        </span>
    );
}

export function Chip({ icon, children }) {
    return (
        <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-ink-2 ring-1 ring-line">
            {icon}
            <span className="truncate">{children}</span>
        </span>
    );
}

// Filter pills with a live count. options: [{ value, label, count }]
export function SegTabs({ value, onChange, options, label }) {
    return (
        <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-subtle p-1 ring-1 ring-line">
            {options.map((o) => {
                const on = o.value === value;
                return (
                    <button
                        key={o.value}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange(o.value)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${on ? "bg-surface text-ink shadow-sm ring-1 ring-line" : "text-ink-3 hover:text-ink"}`}
                    >
                        {o.label}
                        <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${on ? "bg-brand-soft text-brand-ink" : "bg-line text-ink-3"}`}>{o.count}</span>
                    </button>
                );
            })}
        </div>
    );
}
