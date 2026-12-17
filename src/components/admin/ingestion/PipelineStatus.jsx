import Alert from "../../shared/Alert.jsx";
import { fmtCount } from "../../../utils/ingestion.js";
import { panel } from "../../shared/ui.js";

// One strip that answers "can I load data right now?" and shows the memory buffer filling up (backpressure).
export default function PipelineStatus({ status, error, onRetry }) {
    if (error) {
        return <Alert action={<button type="button" onClick={onRetry} className="shrink-0 font-semibold underline">Retry</button>}>{error}</Alert>;
    }
    if (!status) return <div className="h-[72px] pg-shimmer rounded-[14px]" aria-busy="true" />;

    const cap = Math.max(1, status.channelCapacity);
    const used = Math.min(cap, status.bufferedChunks);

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
                        <p className="text-xs font-semibold text-ink-2">Waiting in memory</p>
                        <p className="text-xs text-muted">{used} of {cap} batches, up to {fmtCount(status.chunkSize)} people each</p>
                    </div>
                    <div className="flex gap-1" role="img" aria-label={`${used} of ${cap} memory slots in use`}>
                        {Array.from({ length: cap }, (_, i) => (
                            <span key={i} className={`h-6 w-2.5 rounded-[3px] ${i < used ? "bg-brand" : "bg-subtle"}`} />
                        ))}
                    </div>
                </div>
            </section>

            {!status.ready && status.reason && <Alert tone="warning">{status.reason}</Alert>}
        </div>
    );
}
