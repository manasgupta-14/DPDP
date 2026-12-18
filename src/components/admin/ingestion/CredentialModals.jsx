import { useState } from "react";
import { createProviderCredential } from "../../../api/ingestion.js";
import { EXPIRY_CHOICES, copyText } from "../../../utils/ingestion.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, primaryBtn } from "../../shared/ui.js";

function CopyRow({ label, value }) {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        if (await copyText(value)) {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        }
    };
    return (
        <div>
            <p className="text-xs font-semibold text-ink-2">{label}</p>
            <div className="mt-1.5 flex items-stretch gap-2">
                <code className="min-w-0 flex-1 select-all break-all rounded-[10px] border border-line bg-soft px-3 py-2.5 font-mono text-xs text-ink">{value}</code>
                <button type="button" onClick={copy} className={ghostBtn} aria-label={`Copy ${label}`}>
                    <Icon name={copied ? "check" : "copy"} className="h-4 w-4" />
                    {copied ? "Copied" : "Copy"}
                </button>
            </div>
        </div>
    );
}

// Shown once, right after a key is created. The server cannot show the secret again.
export function SecretModal({ credential, onClose }) {
    const [saved, setSaved] = useState(false);
    return (
        <Modal title="New key created" onClose={() => saved && onClose()}>
            <div className="mx-auto w-full max-w-xl space-y-4 rounded-2xl border border-line bg-surface p-6">
                <h2 className="text-lg font-semibold">Key for {credential.name}</h2>
                <Alert tone="warning">Copy the signing secret now. It is shown only this one time: Kavach keeps it only in encrypted form and cannot show it to you again. If it is lost, revoke this key and create a new one.</Alert>
                <CopyRow label="Provider key (sent as X-Provider-Key)" value={credential.providerKey} />
                <CopyRow label="Signing secret" value={credential.signingSecret} />
                <label className="flex items-start gap-2.5 text-sm text-ink-2">
                    <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--k-brand)]" />
                    I have saved the signing secret in a safe place.
                </label>
                <div className="flex justify-end">
                    <button type="button" onClick={onClose} disabled={!saved} className={primaryBtn}>Done</button>
                </div>
            </div>
        </Modal>
    );
}

export function NewCredentialModal({ sources = [], branches, onCreated, onClose }) {
    const [dataSourceId, setDataSourceId] = useState(sources.length === 1 ? sources[0].id : "");
    const [name, setName] = useState("");
    const [expiry, setExpiry] = useState(365);
    const [orgUnitId, setOrgUnitId] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const submit = async (e) => {
        e.preventDefault();
        if (!dataSourceId) {
            setError("Choose the API Bridge data source this key is for.");
            return;
        }
        if (!name.trim()) {
            setError("Give this key a name, for example the name of the system that will use it.");
            return;
        }
        setBusy(true);
        setError("");
        const res = await createProviderCredential({ dataSourceId, name, orgUnitId, expiresInDays: expiry });
        setBusy(false);
        if (res.ok) onCreated(res.data);
        else setError(res.error);
    };

    return (
        <Modal title="New key" onClose={busy ? () => {} : onClose}>
            <form onSubmit={submit} className="mx-auto w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6">
                <h2 className="pr-8 text-lg font-semibold">Create a key for a system</h2>
                <p className="text-sm text-ink-3">The system uses this key to send people to Kavach. Everything it sends is checked against the secret, so nobody else can send data in its name.</p>
                {error && <Alert>{error}</Alert>}
                <label className="block text-xs font-semibold text-ink-2">
                    Data source
                    <select value={dataSourceId} onChange={(e) => setDataSourceId(e.target.value)} className={field} autoFocus>
                        <option value="">Select an API Bridge source</option>
                        {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </label>
                <label className="block text-xs font-semibold text-ink-2">
                    Name
                    <input value={name} onChange={(e) => setName(e.target.value)} className={field} maxLength={120} placeholder="College ERP" />
                </label>
                <label className="block text-xs font-semibold text-ink-2">
                    Valid for
                    <select value={expiry} onChange={(e) => setExpiry(Number(e.target.value))} className={field}>
                        {EXPIRY_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                </label>
                {branches.length > 0 && (
                    <label className="block text-xs font-semibold text-ink-2">
                        People from this system belong to <span className="font-normal text-muted">(optional)</span>
                        <select value={orgUnitId} onChange={(e) => setOrgUnitId(e.target.value)} className={field}>
                            <option value="">Whole organisation</option>
                            {branches.map((b) => <option key={b.id} value={b.id}>{`${"\u00A0\u00A0".repeat(Math.max(0, b.depth - 1))}${b.name}`}</option>)}
                        </select>
                    </label>
                )}
                <div className="flex gap-2.5">
                    <button type="button" onClick={onClose} disabled={busy} className={`${ghostBtn} flex-1`}>Cancel</button>
                    <button type="submit" disabled={busy} className={`${primaryBtn} flex-[2]`}>{busy ? "Creating..." : "Create key"}</button>
                </div>
            </form>
        </Modal>
    );
}
