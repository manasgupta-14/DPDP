import { useEffect, useState } from "react";
import { getEvidence } from "../../../api/orchestration.js";
import { formatDateTime } from "../../../utils/notices.js";
import DispatchBadge from "../../shared/DispatchBadge.jsx";
import Modal from "../../shared/Modal.jsx";
import { dkModal } from "./styles.js";

const when = (v) => (v ? formatDateTime(v) : "Not yet");

export default function EvidenceModal({ recordId, onClose }) {
    const [state, setState] = useState({ loading: true });

    useEffect(() => {
        let active = true;
        getEvidence(recordId).then((res) => {
            if (active) setState(res.ok ? { data: res.data } : { error: res.error });
        });
        return () => {
            active = false;
        };
    }, [recordId]);

    const { data, loading, error } = state;
    const list = data?.downstreamDispatches ?? [];

    return (
        <Modal title="Audit evidence" onClose={onClose}>
            <div className={dkModal}>
                <h2 className="pr-8 text-lg font-semibold">Audit evidence</h2>
                {loading && <div className="h-24 pg-shimmer rounded-lg" aria-busy="true" />}
                {error && <p role="alert" className="text-sm text-bad-ink">{error}</p>}
                {data && (
                    <>
                        <dl className="space-y-1 break-all text-xs">
                            <div><dt className="text-muted">Receipt</dt><dd>{data.receiptId} ({data.referenceNumber})</dd></div>
                            <div><dt className="text-muted">Receipt hash (SHA-256)</dt><dd className="font-mono">{data.artifactHash}</dd></div>
                            <div><dt className="text-muted">Recorded</dt><dd>{when(data.withdrawnAtUtc)}</dd></div>
                        </dl>
                        {list.length === 0 && <p className="text-sm text-ink-3">No processor or database notification was created for this version.</p>}
                        {list.map((d) => (
                            <section key={d.dispatchId} className="space-y-1 rounded-lg border border-line p-3 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="font-semibold text-ink">{d.processorName} <span className="font-normal text-muted">{d.channel === "DirectDb" ? "Connected database" : "Webhook"}</span></p>
                                    <DispatchBadge status={d.status} />
                                </div>
                                <p>Delivered: {when(d.deliveredAtUtc)} | Acknowledged: {when(d.acknowledgedAtUtc)}</p>
                                <p>Attempts: {d.attemptCount}{d.lastHttpStatusCode ? ` | HTTP ${d.lastHttpStatusCode}` : ""}</p>
                                {d.processorAckReference && <p className="break-all">Reference: {d.processorAckReference}</p>}
                                {d.processorAckNotes && <p className="break-words">{d.processorAckNotes}</p>}
                                {d.lastErrorMessage && <p className="break-words text-bad-ink">{d.lastErrorMessage}</p>}
                                <p className="break-all font-mono text-[11px] text-muted">Payload hash: {d.payloadSha256}</p>
                            </section>
                        ))}
                    </>
                )}
            </div>
        </Modal>
    );
}
