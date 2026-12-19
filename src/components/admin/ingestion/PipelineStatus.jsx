import Alert from "../../shared/Alert.jsx";
import { fmtCount } from "../../../utils/ingestion.js";
import { panel } from "../../shared/ui.js";

const LEVELS = {
    idle: { label: "Empty", box: "bg-subtle", text: "text-muted", pill: "bg-subtle text-muted", hint: "Nothing is waiting in memory." },
    low: { label: "Low", box: "bg-ok", text: "text-ok-ink", pill: "bg-ok-soft text-ok-ink", hint: "Plenty of room left." },
    busy: { label: "Busy", box: "bg-warn", text: "text-warn-ink", pill: "bg-warn-soft text-warn-ink", hint: "Memory is filling up." },
    full: { label: "Full", box: "bg-bad", text: "text-bad-ink", pill: "bg-bad-soft text-bad-ink", hint: "All slots are full. Senders are asked to wait." },
};

function levelOf(used, cap) {
    if (used <= 0) return "idle";
    if (used >= cap) return "full";
    return used / cap < 0.5 ? "low" : "busy";
}

export default function PipelineStatus({ status, error, onRetry }) {
    if (error) {
        return <Alert action={<button type="button" onClick={onRetry} className="shrink-0 font-semibold underline">Retry</button>}>{error}</Alert>;
    }
    if (!status) return <div className="h-[72px] pg-shimmer rounded-[14px]" aria-busy="true" />;

    const cap = Math.max(1, status.channelCapacity);
    const used = Math.min(cap, status.bufferedChunks);
    const level = LEVELS[levelOf(used, cap)];
    const inMemory = used * status.chunkSize;

    return (
        <div className="space-y-3">
            <section className={`${panel} flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-4`}>
                <div className="flex items-center gap-3">
                    <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${status.ready ? "bg-ok" : "bg-warn"}`} />
                    <div>
                        <p className="text-sm font-semibold text-ink">{status.ready ? "Ready to load data" : "Not ready yet"}</p>
                        <p className="text-xs text-muted">
                            {status.ready ? "Rows are saved to a temporary database first, so nothing is lost if the server restarts." : "Loading is paused until the server finishes its set-up."}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-4" title="Rows waiting in memory. When all slots are full, senders are asked to wait.">
                    <div>
                        <p className="flex items-center gap-2 text-xs font-semibold text-ink-2">
                            Waiting in memory
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors duration-500 ${level.pill}`}>{level.label}</span>
                        </p>
                        <p className="text-xs text-muted">{used} of {cap} batches, up to {fmtCount(status.chunkSize)} people each</p>
                        <p className={`text-xs transition-colors duration-500 ${level.text}`}>{used > 0 ? `Up to ${fmtCount(inMemory)} people in memory now. ` : ""}{level.hint}</p>
                    </div>
                    <div className="flex gap-1.5" role="img" aria-label={`${used} of ${cap} memory slots in use, ${level.label}`}>
                        {Array.from({ length: cap }, (_, i) => (
                            <span key={i} className={`h-9 w-4 rounded-[4px] transition-colors duration-500 ${i < used ? `${level.box} ${used >= cap ? "animate-pulse" : ""}` : "bg-subtle"}`} />
                        ))}
                    </div>
                </div>
            </section>

            {!status.ready && status.reason && <Alert tone="warning">{status.reason}</Alert>}
        </div>
    );
}
