import { useCallback, useEffect, useMemo, useState } from "react";
import { getProviderCredentials, revokeProviderCredential, rotateProviderCredential } from "../../../api/ingestion.js";
import { canNow } from "../../../auth/access.js";
import { formatWhen } from "../../../utils/bulkImport.js";
import { credentialState } from "../../../utils/ingestion.js";
import Alert from "../../shared/Alert.jsx";
import Modal from "../../shared/Modal.jsx";
import { dangerBtn, ghostBtn, panel, primaryBtn } from "../../shared/ui.js";
import { CredentialBadge } from "./Badges.jsx";
import { NewCredentialModal, SecretModal } from "./CredentialModals.jsx";
import useBranches from "./useBranches.js";

export default function CredentialsCard({ sources = [] }) {
    const canManage = canNow(["Ingestion.Manage"]);
    const { branches } = useBranches();
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [creating, setCreating] = useState(false);
    const [created, setCreated] = useState(null);
    const [revoking, setRevoking] = useState(null);
    const [rotating, setRotating] = useState(null);
    const [rotated, setRotated] = useState(null);
    const [rotateError, setRotateError] = useState("");
    const [busy, setBusy] = useState(false);

    const apply = useCallback((res) => {
        if (res.ok) {
            setRows(res.data);
            setError("");
        } else {
            setError(res.error);
        }
        setLoading(false);
    }, []);

    const load = useCallback(async () => apply(await getProviderCredentials()), [apply]);

    useEffect(() => {
        let active = true;
        getProviderCredentials().then((res) => {
            if (active) apply(res);
        });
        return () => {
            active = false;
        };
    }, [apply]);

    const branchName = useMemo(() => Object.fromEntries(branches.map((b) => [b.id, b.name])), [branches]);

    const revoke = async () => {
        setBusy(true);
        const res = await revokeProviderCredential(revoking.id);
        setBusy(false);
        if (!res.ok) setError(res.error);
        setRevoking(null);
        load();
    };

    const rotate = async () => {
        setBusy(true);
        setRotateError("");
        const res = await rotateProviderCredential(rotating.id);
        setBusy(false);
        if (!res.ok) return setRotateError(res.error || "Could not rotate this key.");
        setRotating(null);
        setRotated(res.data);
        load();
    };

    return (
        <section className={`${panel} p-6`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold">Keys for connected systems</h2>
                    <p className="mt-0.5 max-w-2xl text-xs text-muted">Each system that pushes people to Kavach (a cloud ERP, or the on-prem agent) gets its own key. Each key belongs to one API Bridge data source. Revoke a key and that system is locked out at once.</p>
                </div>
                {canManage && <button type="button" onClick={() => setCreating(true)} disabled={sources.length === 0} title={sources.length === 0 ? "Add an API Bridge data source first" : undefined} className={primaryBtn}><span aria-hidden className="text-base leading-none">+</span> New key</button>}
            </div>

            {canManage && sources.length === 0 && <div className="mt-4"><Alert tone="warning">No API Bridge data source yet. Add one in Data connectors (Connector mode: API Bridge), then create its key here.</Alert></div>}

            {error && <div className="mt-4"><Alert action={<button type="button" onClick={load} className="shrink-0 font-semibold underline">Retry</button>}>{error}</Alert></div>}

            {loading ? (
                <div className="mt-4 space-y-2" aria-busy="true">{[0, 1].map((i) => <div key={i} className="h-12 pg-shimmer rounded-xl" />)}</div>
            ) : rows.length === 0 ? (
                !error && (
                    <div className="py-12 text-center">
                        <p className="text-sm font-semibold text-ink">No keys yet</p>
                        <p className="mx-auto mt-1 max-w-sm text-xs text-muted">{canManage ? "Create a key, then give it to the team that runs the other system." : "An administrator with the Manage Ingestion permission can create keys."}</p>
                    </div>
                )
            ) : (
                <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[880px] text-left text-sm">
                        <thead>
                            <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                                <th className="py-2 pr-3 font-semibold">Name</th>
                                <th className="py-2 pr-3 font-semibold">Data source</th>
                                <th className="py-2 pr-3 font-semibold">Provider key</th>
                                <th className="py-2 pr-3 font-semibold">Belongs to</th>
                                <th className="py-2 pr-3 font-semibold">Expires</th>
                                <th className="py-2 pr-3 font-semibold">Last used</th>
                                <th className="py-2 pr-3 font-semibold">Status</th>
                                <th className="py-2 font-semibold"><span className="sr-only">Actions</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((c) => {
                                const state = credentialState(c);
                                return (
                                    <tr key={c.id} className="border-b border-line last:border-0">
                                        <td className="py-3 pr-3 font-medium text-ink">{c.name}</td>
                                        <td className="py-3 pr-3 text-ink-3">{c.dataSourceName || "-"}</td>
                                        <td className="py-3 pr-3 font-mono text-xs text-ink-3">{c.providerKey}</td>
                                        <td className="py-3 pr-3 text-ink-3">{c.orgUnitId ? branchName[c.orgUnitId] || "A branch" : "Whole organisation"}</td>
                                        <td className="py-3 pr-3 text-ink-3">{c.expiresAt ? formatWhen(c.expiresAt) : "Never"}</td>
                                        <td className="py-3 pr-3 text-ink-3">{c.lastUsedAt ? formatWhen(c.lastUsedAt) : "Not used yet"}</td>
                                        <td className="py-3 pr-3"><CredentialBadge state={state} /></td>
                                        <td className="py-3 text-right">
                                            {canManage && c.isActive && <button type="button" onClick={() => { setRotateError(""); setRotating(c); }} className="mr-4 text-sm font-semibold text-brand-ink hover:underline">Rotate</button>}
                                            {canManage && c.isActive && <button type="button" onClick={() => setRevoking(c)} className="text-sm font-semibold text-bad-ink hover:underline">Revoke</button>}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {creating && <NewCredentialModal sources={sources} branches={branches} onClose={() => setCreating(false)} onCreated={(c) => { setCreating(false); setCreated(c); load(); }} />}
            {created && <SecretModal credential={created} onClose={() => setCreated(null)} />}

            {rotated && <SecretModal credential={rotated} rotated onClose={() => setRotated(null)} />}

            {rotating && (
                <Modal title="Rotate key" onClose={() => !busy && setRotating(null)}>
                    <div className="mx-auto w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6">
                        <h2 className="pr-8 text-lg font-semibold">Rotate the secret for {rotating.name}?</h2>
                        <Alert tone="warning">The old secret stops working immediately. Give the new secret to the team that runs the other system before you close the next screen.</Alert>
                        <p className="text-sm text-ink-3">The provider key stays the same. The new signing secret is shown only one time.</p>
                        {rotateError && <Alert>{rotateError}</Alert>}
                        <div className="flex gap-2.5">
                            <button type="button" onClick={() => setRotating(null)} disabled={busy} className={`${ghostBtn} flex-1`}>Cancel</button>
                            <button type="button" onClick={rotate} disabled={busy} className={`${dangerBtn} flex-[2]`}>{busy ? "Rotating..." : "Yes, rotate secret"}</button>
                        </div>
                    </div>
                </Modal>
            )}

            {revoking && (
                <Modal title="Revoke key" onClose={() => !busy && setRevoking(null)}>
                    <div className="mx-auto w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6">
                        <h2 className="pr-8 text-lg font-semibold">Revoke the key for {revoking.name}?</h2>
                        <p className="text-sm text-ink-3">The system stops being able to send people to Kavach straight away. This cannot be undone: it would need a new key. People already loaded stay as they are.</p>
                        <div className="flex gap-2.5">
                            <button type="button" onClick={() => setRevoking(null)} disabled={busy} className={`${ghostBtn} flex-1`}>Keep it</button>
                            <button type="button" onClick={revoke} disabled={busy} className={`${dangerBtn} flex-[2]`}>{busy ? "Revoking..." : "Revoke key"}</button>
                        </div>
                    </div>
                </Modal>
            )}
        </section>
    );
}
