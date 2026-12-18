export const JOB_STATUS = {
    RUNNING: "Running",
    COMPLETED: "Completed",
    COMPLETED_WITH_ERRORS: "CompletedWithErrors",
    FAILED: "Failed",
};

export const JOB_STATUSES = [
    { value: JOB_STATUS.RUNNING, label: "Loading" },
    { value: JOB_STATUS.COMPLETED, label: "Completed" },
    { value: JOB_STATUS.COMPLETED_WITH_ERRORS, label: "Completed with errors" },
    { value: JOB_STATUS.FAILED, label: "Failed" },
];

export const JOB_LABEL = Object.fromEntries(JOB_STATUSES.map((s) => [s.value, s.label]));

export const JOB_TONE = {
    [JOB_STATUS.RUNNING]: "bg-brand/15 text-info-ink ring-focus/40",
    [JOB_STATUS.COMPLETED]: "bg-ok/10 text-ok-ink ring-ok/25",
    [JOB_STATUS.COMPLETED_WITH_ERRORS]: "bg-warn/10 text-warn-ink ring-warn/30",
    [JOB_STATUS.FAILED]: "bg-bad/10 text-bad-ink ring-bad/25",
};

// The webhook and the on-prem agent use the same endpoint, so the server stores both as "Webhook".
export const CHANNEL_LABEL = {
    DirectDb: "Read from database",
    Webhook: "Pushed by a system",
    OnPremAgent: "On-prem agent",
};

export const isRunning = (status) => status === JOB_STATUS.RUNNING;

// Provider keys for systems that push people (webhook) wait for the next backend step, where each key gets a data source.
// Flip this to true when that step ships; the screens for it are already in place.
export const SHOW_PROVIDER_KEYS = false;

// A rejected row whose message starts with "Review:" has a possible match that a person must settle by hand.
export const needsManualLink = (reason) => /^review:/i.test(String(reason ?? "").trim());

// Indian digit grouping (1,00,00,000) because loads are counted in lakhs and crores.
export const fmtCount = (n) => Number(n || 0).toLocaleString("en-IN");

export function fmtScale(n) {
    const v = Number(n || 0);
    if (v >= 10000000) return `${(v / 10000000).toFixed(v >= 100000000 ? 0 : 2).replace(/\.?0+$/, "")} crore`;
    if (v >= 100000) return `${(v / 100000).toFixed(v >= 10000000 ? 0 : 1).replace(/\.0$/, "")} lakh`;
    return fmtCount(v);
}

// "dbo|students" (stored by the server for Direct DB jobs) -> "dbo.students"
export const sourceTable = (detail) => (detail ? detail.replace("|", ".") : "");

// "L:12400000" -> "12400000" (the server stores the position as "<type>:<value>")
export const readableCheckpoint = (checkpoint) => (checkpoint ? checkpoint.replace(/^[A-Z]:/, "") : "");

export async function copyText(text) {
    try {
        await navigator.clipboard.writeText(String(text));
        return true;
    } catch {
        return false;
    }
}

export const EXPIRY_CHOICES = [
    { value: 90, label: "90 days" },
    { value: 180, label: "180 days" },
    { value: 365, label: "1 year" },
    { value: 0, label: "Never expires" },
];

export function credentialState(c) {
    if (!c.isActive) return "Revoked";
    if (c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now()) return "Expired";
    return "Active";
}
