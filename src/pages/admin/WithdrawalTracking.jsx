import { useEffect, useState } from "react";
import { getPurposes } from "../../api/consent.js";
import { evaluatePolicy, getDispatches, getEvaluations } from "../../api/orchestration.js";
import EvidenceModal from "../../components/admin/consent/EvidenceModal.jsx";
import { dkAlert, dkBtn, dkCard, dkInput, dkPage, dkPrimary, dkTh } from "../../components/admin/consent/styles.js";
import DispatchBadge from "../../components/shared/DispatchBadge.jsx";
import { formatDateTime } from "../../utils/notices.js";

const PAGE_SIZE = 25;
const STATUSES = ["Acknowledged", "Dispatched", "Retrying", "Pending", "FailedPermanent", "SkippedNoWebhook"];
const DECISIONS = ["PERMIT", "RESTRICT", "REVIEW"];
const when = (v) => (v ? formatDateTime(v) : "-");

function PagedTable({ load, options, filterLabel, head, row }) {
    const [query, setQuery] = useState({ filter: "", page: 1, tick: 0 });
    const [state, setState] = useState({});

    useEffect(() => {
        let active = true;
        load(query).then((res) => {
            if (active) setState({ query, data: res.ok ? res.data : null, error: res.ok ? "" : res.error });
        });
        return () => {
            active = false;
        };
    }, [load, query]);

    const loading = state.query !== query;
    const items = state.data?.items ?? [];
    const pages = Math.max(1, Math.ceil((state.data?.totalCount ?? 0) / PAGE_SIZE));

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-ink-3">{filterLabel}
                    <select value={query.filter} onChange={(e) => setQuery({ ...query, filter: e.target.value, page: 1 })} className={dkInput}>
                        <option value="">All</option>
                        {options.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                </label>
                <button type="button" onClick={() => setQuery({ ...query, tick: query.tick + 1 })} disabled={loading} className={dkBtn}>{loading ? "Loading..." : "Refresh"}</button>
            </div>
            {!loading && state.error && <div role="alert" className={dkAlert}>{state.error}</div>}
            <div className={`${dkCard} overflow-x-auto`}>
                <table className="w-full min-w-[820px] text-xs">
                    <thead className="border-b border-line bg-soft"><tr>{head.map((h) => <th key={h} className={dkTh}>{h}</th>)}</tr></thead>
                    <tbody className="divide-y divide-line">
                        {items.map(row)}
                        {!loading && !state.error && items.length === 0 && <tr><td colSpan={head.length} className="px-4 py-10 text-center text-ink-3">Nothing to show for this filter.</td></tr>}
                    </tbody>
                </table>
            </div>
            <div className="flex items-center gap-2 text-xs text-ink-3">
                <button type="button" onClick={() => setQuery({ ...query, page: query.page - 1 })} disabled={loading || query.page <= 1} className={dkBtn}>Previous</button>
                <span>Page {query.page} of {pages}</span>
                <button type="button" onClick={() => setQuery({ ...query, page: query.page + 1 })} disabled={loading || query.page >= pages} className={dkBtn}>Next</button>
            </div>
        </div>
    );
}

const loadDispatches = ({ filter, page }) => getDispatches({ status: filter, page, pageSize: PAGE_SIZE });
const loadEvaluations = ({ filter, page }) => getEvaluations({ decision: filter, page, pageSize: PAGE_SIZE });

function Simulator({ onEvaluated }) {
    const [purposes, setPurposes] = useState([]);
    const [form, setForm] = useState({ dataPrincipalId: "", consentPurposeId: "" });
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        getPurposes().then((res) => res.ok && setPurposes(res.data));
    }, []);

    const set = (key) => (e) => {
        setForm((f) => ({ ...f, [key]: e.target.value }));
        setResult(null);
    };
    const run = async () => {
        setBusy(true);
        setError("");
        setResult(null);
        const res = await evaluatePolicy({ ...form, dataPrincipalId: form.dataPrincipalId.trim() });
        setBusy(false);
        if (!res.ok) return setError(res.error);
        setResult(res.data);
        onEvaluated();
    };

    return (
        <section className={`${dkCard} space-y-3 p-4`}>
            <h2 className="text-sm font-semibold text-ink">Test a policy decision</h2>
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <label className="text-xs text-ink-3">Data principal ID
                    <input value={form.dataPrincipalId} onChange={set("dataPrincipalId")} className={dkInput} />
                </label>
                <label className="text-xs text-ink-3">Purpose
                    <select value={form.consentPurposeId} onChange={set("consentPurposeId")} className={dkInput}>
                        <option value="">Select a purpose</option>
                        {purposes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                </label>
                <button type="button" onClick={run} disabled={busy || !form.dataPrincipalId.trim() || !form.consentPurposeId} className={dkPrimary}>{busy ? "Testing..." : "Test policy"}</button>
            </div>
            {error && <p role="alert" className="text-xs text-bad-ink">{error}</p>}
            {result && <p role="status" className="flex flex-wrap items-center gap-2 text-xs"><DispatchBadge status={result.decision} />{result.reason}</p>}
        </section>
    );
}

export default function WithdrawalTracking() {
    const [tab, setTab] = useState("dispatches");
    const [evidenceId, setEvidenceId] = useState("");
    const [runs, setRuns] = useState(0);

    return (
        <div className={`${dkPage} space-y-4`}>
            <h1 className="text-[26px] font-bold tracking-tight text-ink">Withdrawal tracking</h1>
            <div role="tablist" className="flex gap-2">
                {[["dispatches", "Notifications"], ["policy", "Policy checks"]].map(([key, label]) => (
                    <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={tab === key ? dkPrimary : dkBtn}>{label}</button>
                ))}
            </div>
            {tab === "dispatches" ? (
                <PagedTable
                    load={loadDispatches} options={STATUSES} filterLabel="Status"
                    head={["Recipient", "Status", "Attempts", "Created", "Acknowledged", "Details", ""]}
                    row={(d) => (
                        <tr key={d.dispatchId} className="align-top">
                            <td className="px-4 py-3"><p className="font-semibold text-ink">{d.processorName}</p><p className="text-muted">{d.processorCode}</p></td>
                            <td className="px-4 py-3"><DispatchBadge status={d.status} /></td>
                            <td className="px-4 py-3">{d.attemptCount} of {d.maxAttempts}</td>
                            <td className="px-4 py-3">{when(d.createdAtUtc)}</td>
                            <td className="px-4 py-3">{when(d.acknowledgedAtUtc)}<p className="text-muted">{d.processorAckReference}</p></td>
                            <td className="max-w-[240px] break-words px-4 py-3 text-ink-3">{d.lastErrorMessage || "-"}</td>
                            <td className="px-4 py-3"><button type="button" onClick={() => setEvidenceId(d.consentRecordId)} className={dkBtn}>Evidence</button></td>
                        </tr>
                    )}
                />
            ) : (
                <>
                    <Simulator onEvaluated={() => setRuns((n) => n + 1)} />
                    <PagedTable
                        key={runs} load={loadEvaluations} options={DECISIONS} filterLabel="Decision"
                        head={["Evaluated", "Decision", "Purpose", "Data principal", "Reason", "Requested by"]}
                        row={(e, i) => (
                            <tr key={e.evaluationId ?? e.id ?? i} className="align-top">
                                <td className="px-4 py-3">{when(e.evaluatedAtUtc)}</td>
                                <td className="px-4 py-3"><DispatchBadge status={e.decision} /></td>
                                <td className="px-4 py-3">{e.purposeCode}</td>
                                <td className="break-all px-4 py-3 font-mono text-[11px]">{e.dataPrincipalId}</td>
                                <td className="px-4 py-3">{e.reason}</td>
                                <td className="px-4 py-3">{e.requestedBySystem || "-"}</td>
                            </tr>
                        )}
                    />
                </>
            )}
            {evidenceId && <EvidenceModal recordId={evidenceId} onClose={() => setEvidenceId("")} />}
        </div>
    );
}
