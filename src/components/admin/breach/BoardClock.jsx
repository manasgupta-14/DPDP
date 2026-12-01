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
    const title = `Deadline ${formatDate(w.deadline)}${w.fromReport ? " (counted from the time it was reported, no discovery date recorded)" : ""}`;
    return (
        <span title={title} className={`${block ? "flex w-full" : "inline-flex"} items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${tone}`}>
            <span aria-hidden>{w.overdue ? "!" : "\u23F1"}</span>
            {w.label}
            {w.fromReport && <span className="font-normal opacity-80">(from report time)</span>}
        </span>
    );
}
