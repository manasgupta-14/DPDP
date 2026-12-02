import { useNow } from "../../../hooks/useNow.js";
import { boardWindow, formatDate } from "../../../utils/breach.js";

// 72-hour Board notification countdown (DPDP Act). Red once the window has passed.
export default function BoardClock({ incident, block = false }) {
    const now = useNow(60000);
    const w = boardWindow(incident, now.getTime());
    if (!w) return null;
    const tone = w.overdue
        ? "bg-bad/10 text-bad-ink ring-bad/40"
        : w.urgent
            ? "bg-warn/15 text-warn-ink ring-warn/40"
            : "bg-brand-soft text-brand-ink ring-brand/30";
    const bar = w.overdue ? "bg-bad" : w.urgent ? "bg-warn" : "bg-brand";
    const title = `Deadline ${formatDate(w.deadline)}${w.fromReport ? " (counted from the time it was reported, no discovery date recorded)" : ""}`;
    if (block) {
        return (
            <div title={title} className={`rounded-xl px-3 py-2.5 ring-1 ${tone}`}>
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                    <span aria-hidden>{w.overdue ? "!" : "\u23F1"}</span>
                    {w.label}
                </p>
                <div role="progressbar" aria-label="72-hour Board window used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(w.pct)} className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/10">
                    <div className={`h-full rounded-full ${bar}`} style={{ width: `${w.pct}%` }} />
                </div>
                <p className="mt-1.5 text-[11px] font-normal opacity-80">
                    Deadline {formatDate(w.deadline)}{w.fromReport ? " · counted from report time" : ""}
                </p>
            </div>
        );
    }
    return (
        <span title={title} className={`${block ? "flex w-full" : "inline-flex"} items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${tone}`}>
            <span aria-hidden>{w.overdue ? "!" : "\u23F1"}</span>
            {w.label}
            {w.fromReport && <span className="font-normal opacity-80">(from report time)</span>}
        </span>
    );
}