import { useCallback, useEffect, useState } from "react";
import { getIngestionFailures } from "../../../api/ingestion.js";
import { fmtCount } from "../../../utils/ingestion.js";
import Alert from "../../shared/Alert.jsx";
import { ghostBtn, panel } from "../../shared/ui.js";

const PAGE = 50;

// Rows that were rejected. The server masks e-mail addresses, because rejected rows still hold personal data.
export default function FailureTable({ jobId, total }) {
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

    const more = async () => {
        setLoading(true);
        apply(await getIngestionFailures(jobId, { page: page + 1, pageSize: PAGE }), page + 1);
    };

    return (
        <section className={`${panel} p-6`}>
            <h2 className="text-lg font-semibold">Rejected rows</h2>
            <p className="mt-0.5 text-xs text-muted">These rows were skipped and nothing was saved for them. Fix them in the source system and load again: people who are already in Kavach are updated, not duplicated.</p>

            {error && <div className="mt-4"><Alert>{error}</Alert></div>}

            {loading && rows.length === 0 ? (
                <div className="mt-4 space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-10 pg-shimmer rounded-xl" />)}</div>
            ) : rows.length === 0 ? (
                !error && <p className="py-8 text-center text-sm text-muted">No rejected rows were found.</p>
            ) : (
                <>
                    <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[560px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                                    <th className="py-2 pr-3 font-semibold">Id in source</th>
                                    <th className="py-2 pr-3 font-semibold">E-mail</th>
                                    <th className="py-2 font-semibold">Why it was rejected</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.id} className="border-b border-line last:border-0">
                                        <td className="py-2.5 pr-3 font-mono text-xs text-ink-2">{r.sourceId || "-"}</td>
                                        <td className="py-2.5 pr-3 text-ink-3">{r.email || "-"}</td>
                                        <td className="py-2.5 text-ink-2">{r.reason || "-"}</td>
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
