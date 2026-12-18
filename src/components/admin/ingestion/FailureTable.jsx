import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getIngestionFailures } from "../../../api/ingestion.js";
import { canNow } from "../../../auth/access.js";
import { fmtCount, needsManualLink } from "../../../utils/ingestion.js";
import Alert from "../../shared/Alert.jsx";
import { ghostBtn, panel } from "../../shared/ui.js";

const PAGE = 50;

// Rows that were rejected. The server masks e-mail addresses, because rejected rows still hold personal data.
export default function FailureTable({ jobId, total, dataSourceId = "" }) {
    const navigate = useNavigate();
    const canLink = canNow(["IdentityMap.Manage"]);
    const [rows, setRows] = useState([]);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const apply = useCallback((res, nextPage) => {
        if (res.ok) {
            setRows((prev) => (nextPage === 1 ? res.data.rows : [...prev, ...res.data.rows]));
            setPage(nextPage);
            setError("");
        } else {
            setError(res.error);
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        let active = true;
        getIngestionFailures(jobId, { page: 1, pageSize: PAGE }).then((res) => {
            if (active) apply(res, 1);
        });
        return () => {
            active = false;
        };
    }, [jobId, apply]);

    // "Review:" rows have a possible match that Kavach will not settle by itself. A DPO or Admin links the person by hand
    // on the Identity links screen, where the data source and the key from this row are already filled in.
    const linkByHand = (r) =>
        navigate("/dashboard/connectors?tab=identity", {
            state: { linkFromIngestion: { dataSourceId, externalKey: r.sourceId, maskedEmail: r.email, reason: r.reason } },
        });

    const more = async () => {
        setLoading(true);
        apply(await getIngestionFailures(jobId, { page: page + 1, pageSize: PAGE }), page + 1);
    };

    return (
        <section className={`${panel} p-6`}>
            <h2 className="text-lg font-semibold">Rejected rows</h2>
            <p className="mt-0.5 text-xs text-muted">These rows were skipped and nothing was saved for them. Fix them in the source system and load again: people who are already in Kavach are updated, not duplicated. A row that starts with "Review:" needs a person to link it by hand.</p>

            {error && <div className="mt-4"><Alert>{error}</Alert></div>}

            {loading && rows.length === 0 ? (
                <div className="mt-4 space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-10 pg-shimmer rounded-xl" />)}</div>
            ) : rows.length === 0 ? (
                !error && <p className="py-8 text-center text-sm text-muted">No rejected rows were found.</p>
            ) : (
                <>
                    <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[640px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                                    <th className="py-2 pr-3 font-semibold">Id in source</th>
                                    <th className="py-2 pr-3 font-semibold">E-mail</th>
                                    <th className="py-2 pr-3 font-semibold">Why it was rejected</th>
                                    <th className="py-2 font-semibold"><span className="sr-only">Action</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.id} className="border-b border-line last:border-0">
                                        <td className="py-2.5 pr-3 font-mono text-xs text-ink-2">{r.sourceId || "-"}</td>
                                        <td className="py-2.5 pr-3 text-ink-3">{r.email || "-"}</td>
                                        <td className="py-2.5 pr-3 text-ink-2">{r.reason || "-"}</td>
                                        <td className="whitespace-nowrap py-2.5 text-right">
                                            {needsManualLink(r.reason) && (canLink
                                                ? <button type="button" onClick={() => linkByHand(r)} className={`${ghostBtn} !px-3 !py-1.5`}>Link by hand</button>
                                                : <span className="text-xs text-muted" title="Linking needs the Manage Identity Links permission (DPO or Admin).">Ask a DPO or Admin</span>)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-3">
                        <p className="text-xs text-muted">Showing {fmtCount(rows.length)} of {fmtCount(total)}</p>
                        {rows.length < total && (
                            <button type="button" onClick={more} disabled={loading} className={ghostBtn}>{loading ? "Loading..." : "Show more"}</button>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}
