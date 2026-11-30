export const initialsOf = (name) => {
    const parts = String(name || "").replace(/[^\p{L}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
};

const base = "whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50";
export const actionBtn = `${base} text-brand-ink hover:bg-brand-soft`;
export const dangerAct = `${base} bg-bad-soft text-bad-ink hover:bg-bad hover:text-white`;
export const okAct = `${base} bg-ok-soft text-ok-ink hover:bg-ok hover:text-white`;
