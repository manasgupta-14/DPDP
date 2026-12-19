import { useState } from "react";
import { generateApiBridgeSecret } from "../../../api/connector.js";
import Alert from "../../shared/Alert.jsx";
import Modal from "../../shared/Modal.jsx";
import { dangerBtn, ghostBtn, primaryBtn } from "../../shared/ui.js";
import { CopyRow } from "../ingestion/CredentialModals.jsx";

export default function ApiBridgeSecretModal({ source, onClose, onCreated }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);
    const [saved, setSaved] = useState(false);

    const create = async () => {
        setBusy(true);
        setError("");
        const res = await generateApiBridgeSecret(source.id);
        setBusy(false);
        if (!res.ok) return setError(res.error || "Could not create the signing secret.");
        setResult(res.data);
        onCreated?.(source.id);
    };

    const close = () => {
        if (busy) return;
        if (result && !saved) return;
        onClose();
    };

    return (
        <Modal title="Signing secret" onClose={close}>
            <div className="mx-auto w-full max-w-xl space-y-4 rounded-2xl border border-line bg-surface p-6">
                <h2 className="pr-8 text-lg font-semibold">Signing secret for {source.name}</h2>
                {!result ? (
                    <>
                        <p className="text-sm text-ink-3">Kavach uses this secret to sign every message it sends to the endpoint address of this source, so the other system can check the message really came from Kavach.</p>
                        {source.hasApiBridgeSecret && <Alert tone="warning">A secret is already set for this source. Creating a new one means the other system must be given the new secret.</Alert>}
                        <Alert tone="warning">The secret is shown only one time. Copy it straight away: Kavach keeps it only in encrypted form and cannot show it again.</Alert>
                        {error && <Alert>{error}</Alert>}
                        <div className="flex justify-end gap-2.5">
                            <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                            <button type="button" onClick={create} disabled={busy} className={source.hasApiBridgeSecret ? dangerBtn : primaryBtn}>{busy ? "Creating..." : source.hasApiBridgeSecret ? "Rotate signing secret" : "Signing secret banao"}</button>
                        </div>
                    </>
                ) : (
                    <>
                        <Alert tone="warning">Copy the signing secret now. It is shown only this one time and cannot be shown again. If it is lost, create a new one.</Alert>
                        <CopyRow label="Signing secret" value={result.signingSecret} />
                        {result.note && <p className="text-sm text-ink-3">{result.note}</p>}
                        <label className="flex items-start gap-2.5 text-sm text-ink-2">
                            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--k-brand)]" />
                            I have saved the signing secret in a safe place.
                        </label>
                        <div className="flex justify-end">
                            <button type="button" onClick={onClose} disabled={!saved} className={primaryBtn}>Done</button>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}
