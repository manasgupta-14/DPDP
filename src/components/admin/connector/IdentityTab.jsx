import { useCallback, useEffect, useState } from "react";
import { getIdentityMapsByPrincipal, linkIdentity, resolveIdentity, unlinkIdentity } from "../../../api/connector.js";
import { formatDate } from "../../../utils/breach.js";
import { canNow } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn, dangerBtn } from "../../shared/ui.js";
import { Empty, errText, lbl, PrincipalPicker, Shimmer, SourceSelect, td, th } from "./bits.jsx";
import { shortId } from "./helpers.js";

function LinkForm({ principal, sources, onClose, onSaved }) {
    const [sourceId, setSourceId] = useState("");
    const [key, setKey] = useState("");
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const submit = async (e) => {
        e.preventDefault();
        const found = {};
        if (!sourceId) found.source = "Select a data source.";
        if (!key.trim()) found.key = "Enter the identifier used in that database.";
        setErrors(found);
        if (Object.keys(found).length) return;
        setBusy(true);
        setError("");
        const res = await linkIdentity({ dataPrincipalId: principal.id, dataSourceId: sourceId, externalKey: key });
        setBusy(false);
        if (!res.ok) return setError(res.error);
        onSaved("Identity linked.");
    };
    return (
        <Modal title="Link external identity" onClose={() => !busy && onClose()}>
            <form onSubmit={submit} noValidate className={`${panel} space-y-3 p-5 sm:p-6`}>
                <div className="pr-8">
                    <h2 className="text-lg font-semibold">Link external identity</h2>
                    <p className="mt-1 text-sm text-ink-3">Connects <span className="font-semibold text-ink">{principal.name || principal.referenceId}</span> to their identifier in another database (for example a Roll No or Student ID), so erasure can find their rows there.</p>
                </div>
                <label className={lbl}>Data source<SourceSelect value={sourceId} onChange={(v) => { setSourceId(v); setErrors((e) => ({ ...e, source: undefined })); }} sources={sources} disabled={busy} /><span className={errText}>{errors.source}</span></label>
                <label className={lbl}>External key
                    <input value={key} onChange={(e) => { setKey(e.target.value); setErrors((er) => ({ ...er, key: undefined })); }} disabled={busy} autoComplete="off" placeholder="e.g. 2021CS104" className={field} />
                    <span className={errText}>{errors.key}</span>
                    <span className="mt-1 block text-xs text-muted">Stored encrypted. Only a masked version is shown afterwards.</span>
                </label>
                <Alert>{error}</Alert>
                <div className="flex justify-end gap-2.5 pt-1">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Linking..." : "Link identity"}</button>
                </div>
            </form>
        </Modal>
    );
}

function Resolver({ sources }) {
    const [sourceId, setSourceId] = useState("");
    const [key, setKey] = useState("");
    const [busy, setBusy] = useState(false);
    const [out, setOut] = useState(null);
    const go = async (e) => {
        e.preventDefault();
        if (!sourceId || !key.trim()) return setOut({ ok: false, text: "Select a data source and enter a key." });
        setBusy(true);
        const res = await resolveIdentity(sourceId, key);
        setBusy(false);
        setOut(res.ok ? { ok: true, text: `Linked to data principal ${res.data.dataPrincipalId}` } : { ok: false, text: res.error });
    };
    return (
        <form onSubmit={go} className={`${panel} space-y-3 p-5`}>
            <p className="text-sm font-semibold text-ink">Look up a key</p>
            <p className="text-xs text-muted">Find which data principal a Roll No / Student ID belongs to.</p>
            <div className="grid gap-x-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <label className={lbl}>Data source<SourceSelect value={sourceId} onChange={setSourceId} sources={sources} /></label>
                <label className={lbl}>External key<input value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" className={field} /></label>
                <button type="submit" disabled={busy} className={`${ghostBtn} mt-1.5`}>{busy ? "Looking up..." : "Look up"}</button>
            </div>
            {out && <Alert tone={out.ok ? "success" : "error"}>{out.text}</Alert>}
        </form>
    );
}

export default function IdentityTab({ sources }) {
    const manage = canNow(["RetentionPolicy.Manage"]);
    const [principal, setPrincipal] = useState(null);
    const [state, setState] = useState({ loading: false, rows: [], error: "" });
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");

    const load = useCallback(async (id) => {
        setState((s) => ({ ...s, loading: true }));
        const res = await getIdentityMapsByPrincipal(id);
        setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
    }, []);

    useEffect(() => {
        let active = true;
        if (!principal) return undefined;
        getIdentityMapsByPrincipal(principal.id).then((res) => {
            if (active) setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
        });
        return () => { active = false; };
    }, [principal]);

    const pick = (p) => { setPrincipal(p); setFlash(""); setState(p ? { loading: true, rows: [], error: "" } : { loading: false, rows: [], error: "" }); };
    const nameOf = (id) => sources.rows.find((s) => s.id === id)?.name;
    const unlink = async () => {
        const item = modal.item;
        const res = await unlinkIdentity(item.id);
        if (!res.ok) return setModal({ ...modal, error: res.error });
        setModal(null);
        setFlash("Link removed.");
        load(principal.id);
    };

    return (
        <>
            <p className="max-w-3xl text-sm text-ink-3">Many databases know a person only by their own ID (Roll No, Student ID). A link tells the platform which row in which database belongs to which data principal. Raw keys are never shown.</p>
            <div className={`${panel} space-y-3 p-5`}>
                <label className={lbl}>Data principal<PrincipalPicker value={principal} onChange={pick} /></label>
            </div>
            {flash && <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}
            {principal && (
                <>
                    {state.error && <Alert action={<button type="button" onClick={() => load(principal.id)} className="shrink-0 font-semibold underline">Retry</button>}>{state.error}</Alert>}
                    <div className={`${panel} overflow-hidden`}>
                        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                            <span className="text-sm font-semibold text-ink">Linked identities</span>
                            <div className="flex gap-2">
                                <button type="button" onClick={() => load(principal.id)} disabled={state.loading} className={ghostBtn}><Icon name="refresh" className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />Refresh</button>
                                {manage && <button type="button" onClick={() => { setFlash(""); setModal({ kind: "link" }); }} className={primaryBtn}>+ Link identity</button>}
                            </div>
                        </div>
                        {state.loading ? <Shimmer rows={2} /> : state.rows.length === 0 ? <Empty title="No linked identities">This person is not linked to any external database yet.</Empty> : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[640px]">
                                    <thead className="bg-soft"><tr><th className={`${th} pl-5`}>Data source</th><th className={th}>External key</th><th className={th}>HMAC hash</th><th className={th}>Linked</th><th className={`${th} pr-5`} /></tr></thead>
                                    <tbody className="divide-y divide-line">
                                        {state.rows.map((m) => (
                                            <tr key={m.id} className="hover:bg-soft">
                                                <td className={`${td} pl-5 font-medium text-ink`}>{m.dataSourceName || nameOf(m.dataSourceId) || shortId(m.dataSourceId)}</td>
                                                <td className={`${td} font-mono text-[13px]`}>{m.masked}</td>
                                                <td className={`${td} font-mono text-xs text-muted`} title={m.hmac}>{m.hmac ? `${m.hmac.slice(0, 14)}…` : "-"}</td>
                                                <td className={td}>{formatDate(m.createdAt)}</td>
                                                <td className={`${td} pr-5 text-right`}>{manage && <button type="button" onClick={() => setModal({ kind: "unlink", item: m })} className="font-semibold text-bad-ink hover:underline">Unlink</button>}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}
            <Resolver sources={sources.rows} />
            {modal?.kind === "link" && <LinkForm principal={principal} sources={sources.rows} onClose={() => setModal(null)} onSaved={(m) => { setModal(null); setFlash(m); load(principal.id); }} />}
            {modal?.kind === "unlink" && (
                <Modal title="Unlink identity" onClose={() => setModal(null)}>
                    <div className={`${panel} mx-auto max-w-md space-y-4 p-5 sm:p-6`}>
                        <h2 className="pr-8 text-lg font-semibold">Unlink {modal.item.masked}?</h2>
                        <p className="text-sm text-ink-3">Erasure jobs will no longer be able to find this person's rows in that database.</p>
                        <Alert>{modal.error}</Alert>
                        <div className="flex justify-end gap-2.5">
                            <button type="button" onClick={() => setModal(null)} className={ghostBtn}>Cancel</button>
                            <button type="button" onClick={unlink} className={dangerBtn}>Unlink</button>
                        </div>
                    </div>
                </Modal>
            )}
        </>
    );
}
