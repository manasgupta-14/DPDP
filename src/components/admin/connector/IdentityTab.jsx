import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { confirmIdentityLink, DISCOVERY_OUTCOMES, discoverIdentity, getIdentityMapsByPrincipal, labelOf, linkIdentity, resolveIdentity, toneOf, unlinkIdentity } from "../../../api/connector.js";
import { formatDate } from "../../../utils/breach.js";
import { canNow } from "../../../auth/access.js";
import Alert from "../../shared/Alert.jsx";
import Icon from "../../shared/Icon.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn, dangerBtn } from "../../shared/ui.js";
import { Empty, ErrorState, errText, lbl, Pill, PrincipalPicker, Shimmer, SourceSelect, td, th } from "./bits.jsx";
import { shortId } from "./helpers.js";
import { only } from "../../../utils/validate.js";

function LinkForm({ principal, sources, initial, onClose, onSaved }) {
    const [sourceId, setSourceId] = useState(initial?.dataSourceId || "");
    const [key, setKey] = useState(initial?.externalKey || "");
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
                    <input value={key} onChange={only("key", (e) => { setKey(e.target.value); setErrors((er) => ({ ...er, key: undefined })); })} disabled={busy} autoComplete="off" placeholder="e.g. 2021CS104" className={field} />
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

// Step 8: Kavach searches the approved e-mail / phone columns of each external source for this person and offers the keys
// it finds. Nothing is linked until a person confirms one candidate. The real key never reaches the browser.
function DiscoverPanel({ principal, sources, manage, onLinked }) {
    const [sourceId, setSourceId] = useState("");
    const [state, setState] = useState({ loading: false, data: null, error: "" });
    const [busyToken, setBusyToken] = useState("");
    const [note, setNote] = useState("");

    const run = async () => {
        setState({ loading: true, data: null, error: "" });
        setNote("");
        const res = await discoverIdentity(principal.id, sourceId);
        setState(res.ok ? { loading: false, data: res.data, error: "" } : { loading: false, data: null, error: res.error });
    };

    const confirm = async (c) => {
        setBusyToken(c.token);
        setNote("");
        const res = await confirmIdentityLink(c.token);
        setBusyToken("");
        if (!res.ok) return setState((s) => ({ ...s, error: res.error }));
        setNote(`Linked ${c.maskedKey} to ${res.data.dataSourceName || "the data source"}. Create a new dry run for any job that was blocked by this missing link.`);
        setState((s) => ({ ...s, error: "" }));
        onLinked();
        const again = await discoverIdentity(principal.id, sourceId);
        if (again.ok) setState({ loading: false, data: again.data, error: "" });
    };

    const d = state.data;
    return (
        <div className={`${panel} overflow-hidden`}>
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-3.5">
                <div>
                    <p className="text-sm font-semibold text-ink">Find in external databases</p>
                    <p className="mt-0.5 max-w-xl text-xs text-muted">Searches the approved e-mail and phone columns of each source for this person. Nothing is linked until you confirm a match. A match stays valid for 30 minutes.</p>
                </div>
                {manage && (
                    <div className="flex flex-wrap items-end gap-2">
                        <label className={`${lbl} w-56`}>Data source<SourceSelect value={sourceId} onChange={setSourceId} sources={sources} allowAll allLabel="All external sources" disabled={state.loading} /></label>
                        <button type="button" onClick={run} disabled={state.loading} className={`${primaryBtn} mb-0.5`}><Icon name="search" className={`h-4 w-4 ${state.loading ? "animate-pulse" : ""}`} />{state.loading ? "Searching..." : "Find matches"}</button>
                    </div>
                )}
            </div>
            <ErrorState error={state.error} onRetry={manage ? run : undefined} />
            {note && <div className="px-5 pt-4"><Alert tone="success">{note}</Alert></div>}
            {state.loading ? <Shimmer rows={2} /> : !d ? (
                <Empty title="No search run yet">{manage ? "Press \"Find matches\" to look for this person in the connected databases." : "You need the IdentityMap.Manage permission to search for matches."}</Empty>
            ) : d.sources.length === 0 ? (
                <Empty title="No external sources searched">There is no active external data source to search.</Empty>
            ) : (
                <div className="divide-y divide-line">
                    {d.sources.map((s) => (
                        <div key={s.dataSourceId} className="space-y-2 px-5 py-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-ink">{s.sourceName || nameFallback(sources, s.dataSourceId)}</span>
                                <Pill tone={toneOf(DISCOVERY_OUTCOMES, s.outcome)}>{labelOf(DISCOVERY_OUTCOMES, s.outcome)}</Pill>
                                {s.existingMaskedKey && <span className="font-mono text-xs text-muted">linked key {s.existingMaskedKey}</span>}
                            </div>
                            {s.candidates.length > 0 && (
                                <div className="overflow-x-auto rounded-lg border border-line">
                                    <table className="w-full min-w-[520px]">
                                        <thead className="bg-soft"><tr><th className={`${th} pl-4`}>Key found</th><th className={th}>Matched on</th><th className={`${th} pr-4`} /></tr></thead>
                                        <tbody className="divide-y divide-line">
                                            {s.candidates.map((c) => (
                                                <tr key={c.token || c.maskedKey} className="align-top">
                                                    <td className={`${td} pl-4 font-mono text-[13px]`}>{c.maskedKey}</td>
                                                    <td className={td}>{c.matchedIn.length ? c.matchedIn.join(", ") : "-"}{c.linkedToAnother && <p className="mt-1 text-xs font-semibold text-bad-ink">Already linked to another data principal</p>}</td>
                                                    <td className={`${td} pr-4 text-right`}>
                                                        {manage && !c.linkedToAnother && s.outcome !== 0 && <button type="button" onClick={() => confirm(c)} disabled={!!busyToken} className={`${ghostBtn} !px-3 !py-1.5`}>{busyToken === c.token ? "Linking..." : "Confirm & link"}</button>}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                            {s.outcome === 2 && <p className="text-xs text-warn-ink">More than one record matched. Check which one is really this person before you confirm, or use "Link identity" with the right key.</p>}
                            {s.notes.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-xs text-ink-3">{s.notes.map((n, k) => <li key={k}>{n}</li>)}</ul>}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

const nameFallback = (sources, id) => sources.find((x) => x.id === id)?.name || shortId(id);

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
                <label className={lbl}>External key<input value={key} onChange={only("key", (e) => setKey(e.target.value))} autoComplete="off" className={field} /></label>
                <button type="submit" disabled={busy} className={`${ghostBtn} mt-1.5`}>{busy ? "Looking up..." : "Look up"}</button>
            </div>
            {out && <Alert tone={out.ok ? "success" : "error"}>{out.text}</Alert>}
        </form>
    );
}

export default function IdentityTab({ sources }) {
    const manage = canNow(["IdentityMap.Manage"]);
    // Set when the user came here with "Link by hand" from a rejected ingestion row (kept in memory only, never in the address).
    const location = useLocation();
    const [fromRow, setFromRow] = useState(() => location.state?.linkFromIngestion ?? null);
    const [principal, setPrincipal] = useState(null);
    const [state, setState] = useState({ loading: false, rows: [], error: "" });
    const [modal, setModal] = useState(null);
    const [flash, setFlash] = useState("");
    const [unlinking, setUnlinking] = useState(false);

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
        setUnlinking(true);
        const res = await unlinkIdentity(item.id);
        setUnlinking(false);
        if (!res.ok) return setModal({ ...modal, error: res.error });
        setModal(null);
        setFlash("Link removed.");
        load(principal.id);
    };

    return (
        <>
            <p className="max-w-3xl text-sm text-ink-3">Many databases know a person only by their own ID (Roll No, Student ID). A link tells the platform which row in which database belongs to which data principal. Raw keys are never shown.</p>
            {fromRow && (
                <Alert tone="info" action={<button type="button" aria-label="Dismiss" onClick={() => setFromRow(null)} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>
                    Linking a person from a rejected row of a load{fromRow.externalKey ? <> (id in source <span className="font-mono">{fromRow.externalKey}</span>{fromRow.maskedEmail ? `, e-mail ${fromRow.maskedEmail}` : ""})</> : ""}. Choose the right data principal below, then press &ldquo;+ Link identity&rdquo;. The data source and the key are already filled in.
                </Alert>
            )}
            <div className={`${panel} space-y-3 p-5`}>
                <label className={lbl}>Data principal<PrincipalPicker value={principal} onChange={pick} /></label>
            </div>
            {flash && <Alert tone="success" action={<button type="button" aria-label="Dismiss" onClick={() => setFlash("")} className="text-lg leading-none text-muted hover:text-ink">&times;</button>}>{flash}</Alert>}
            {principal && (
                <>
                    <ErrorState error={state.error} onRetry={() => load(principal.id)} />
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
            {principal && <DiscoverPanel key={principal.id} principal={principal} sources={sources.rows} manage={manage} onLinked={() => load(principal.id)} />}
            <Resolver sources={sources.rows} />
            {modal?.kind === "link" && <LinkForm principal={principal} sources={sources.rows} initial={fromRow} onClose={() => setModal(null)} onSaved={(m) => { setModal(null); setFlash(m); setFromRow(null); load(principal.id); }} />}
            {modal?.kind === "unlink" && (
                <Modal title="Unlink identity" onClose={() => setModal(null)}>
                    <div className={`${panel} mx-auto max-w-md space-y-4 p-5 sm:p-6`}>
                        <h2 className="pr-8 text-lg font-semibold">Unlink {modal.item.masked}?</h2>
                        <p className="text-sm text-ink-3">Erasure jobs will no longer be able to find this person's rows in that database.</p>
                        <Alert>{modal.error}</Alert>
                        <div className="flex justify-end gap-2.5">
                            <button type="button" onClick={() => setModal(null)} disabled={unlinking} className={ghostBtn}>Cancel</button>
                            <button type="button" onClick={unlink} disabled={unlinking} className={dangerBtn}>{unlinking ? "Unlinking..." : "Unlink"}</button>
                        </div>
                    </div>
                </Modal>
            )}
        </>
    );
}
