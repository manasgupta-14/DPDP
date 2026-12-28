import { useState } from "react";
import { withdrawWithOrchestration } from "../../api/orchestration.js";
import { dkBtn, dkInput, dkModal } from "../admin/consent/styles.js";
import Modal from "./Modal.jsx";
import { dangerBtn } from "./ui.js";

export default function WithdrawModal({ recordId, purposes, onClose, onDone }) {
    const [mode, setMode] = useState("all");
    const [picked, setPicked] = useState(() => new Set());
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    // Selecting purposes needs the real purpose ids from the API. Names are never guessed into ids.
    const canSelect = purposes.length > 0 && purposes.every((p) => p.realId);

    const toggle = (id) => setPicked((old) => {
        const next = new Set(old);
        if (!next.delete(id)) next.add(id);
        return next;
    });

    const submit = async () => {
        if (mode === "some" && picked.size === 0) return setError("Select at least one purpose.");
        setBusy(true);
        setError("");
        const res = await withdrawWithOrchestration(recordId, { purposeIds: mode === "all" ? [] : [...picked], reason });
        setBusy(false);
        if (!res.ok) return setError(res.error);
        onDone(mode === "all" ? "All consent withdrawn." : "Selected consent withdrawn.");
        onClose();
    };

    const option = (value, label, hint, disabled) => (
        <label className={`flex items-start gap-2 text-sm ${disabled ? "text-muted" : "text-ink"}`}>
            <input type="radio" name="withdraw-mode" checked={mode === value} onChange={() => setMode(value)} disabled={busy || disabled} className="mt-1 accent-brand" />
            <span><span className="font-semibold">{label}</span><span className="block text-xs text-muted">{hint}</span></span>
        </label>
    );

    return (
        <Modal title="Withdraw consent" onClose={() => !busy && onClose()}>
            <div className={dkModal}>
                <h2 className="pr-8 text-lg font-semibold">Withdraw consent</h2>
                {option("all", "All purposes", "Includes required purposes. Connected systems are told to stop, and data in connected databases may be permanently redacted.")}
                {option("some", "Only the purposes I select", canSelect ? "Other purposes stay as they are." : "Not available yet: the server does not send purpose ids.", !canSelect)}
                {mode === "some" && (
                    <ul className="space-y-1.5 rounded-lg border border-line bg-soft p-3">
                        {purposes.map((p) => (
                            <li key={p.purposeId}>
                                <label className="flex items-center gap-2 text-sm">
                                    <input type="checkbox" checked={picked.has(p.purposeId)} onChange={() => toggle(p.purposeId)} disabled={busy || p.mandatory} className="accent-brand" />
                                    {p.name}{p.mandatory && <span className="text-xs text-muted">(required)</span>}
                                </label>
                            </li>
                        ))}
                    </ul>
                )}
                <label className="block text-xs font-medium text-ink-3">Reason (optional)
                    <input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} disabled={busy} className={dkInput} />
                </label>
                {error && <p role="alert" className="text-xs text-bad-ink">{error}</p>}
                <div className="flex justify-end gap-2.5">
                    <button type="button" onClick={onClose} disabled={busy} className={dkBtn}>Cancel</button>
                    <button type="button" onClick={submit} disabled={busy} className={dangerBtn}>{busy ? "Withdrawing..." : "Withdraw consent"}</button>
                </div>
            </div>
        </Modal>
    );
}
