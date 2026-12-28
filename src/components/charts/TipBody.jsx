import { fmtNum } from "./core.js";

export default function TipBody({ title, rows }) {
    return (
        <>
            {title && <p className="font-semibold text-ink">{title}</p>}
            {rows.map((r, ki) => (
                <p key={`${r.name}-${ki}`} className="mt-1 flex items-center justify-between gap-3 text-ink-3">
                    <span className="inline-flex items-center gap-1.5">
                        <i className="h-2 w-2 rounded-full" style={{ background: r.color }} />
                        {r.name}
                    </span>
                    <b className="tabular-nums text-ink">{r.display ?? fmtNum(r.value)}</b>
                </p>
            ))}
        </>
    );
}
