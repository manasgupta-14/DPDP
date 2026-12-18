import { JOB_LABEL, JOB_STATUS, JOB_TONE } from "../../../utils/ingestion.js";

const base = "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1";
const fallback = "bg-line text-ink-2 ring-line-strong";

export function JobBadge({ status }) {
    return (
        <span className={`${base} ${JOB_TONE[status] ?? fallback}`}>
            {status === JOB_STATUS.RUNNING && <span aria-hidden className="mr-1.5 h-1.5 w-1.5 animate-pulse rounded-full bg-info-ink" />}
            {JOB_LABEL[status] ?? (status || "Not recorded")}
        </span>
    );
}

const CRED_TONE = {
    Active: "bg-ok/10 text-ok-ink ring-ok/25",
    Expired: "bg-warn/10 text-warn-ink ring-warn/30",
    Revoked: "bg-bad/10 text-bad-ink ring-bad/25",
};

export function CredentialBadge({ state }) {
    return <span className={`${base} ${CRED_TONE[state] ?? fallback}`}>{state}</span>;
}
