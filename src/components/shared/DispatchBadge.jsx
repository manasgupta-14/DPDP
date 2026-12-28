const WAIT = "bg-warn-soft text-warn-ink ring-warn/25";
const TONES = {
    Acknowledged: ["Acknowledged", "bg-ok-soft text-ok-ink ring-ok/25"],
    Dispatched: ["Dispatched", "bg-brand-soft text-brand-ink ring-brand/25"],
    Retrying: ["Retrying", WAIT],
    Pending: ["Pending", WAIT],
    FailedPermanent: ["Failed", "bg-bad-soft text-bad-ink ring-bad/25"],
    SkippedNoWebhook: ["Not sent", "bg-subtle text-ink-2 ring-line-strong"],
    PERMIT: ["Permit", "bg-ok-soft text-ok-ink ring-ok/25"],
    RESTRICT: ["Restrict", "bg-bad-soft text-bad-ink ring-bad/25"],
    REVIEW: ["Review", WAIT],
};

export default function DispatchBadge({ status }) {
    const [label, tone] = TONES[status] || [status || "Unknown", "bg-subtle text-ink-2 ring-line-strong"];
    return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${tone}`}>{label}</span>;
}
