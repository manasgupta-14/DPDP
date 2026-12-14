import { apiFetch, BASE_URL } from "./client.js";

// Backend: TableInventoryController (/api/TableInventory) and ColumnSuggestionsController (/api/ColumnSuggestions).
// Enums travel as numbers. Only the 403 text is added here; every other error text comes from the server.
const seg = (id) => encodeURIComponent(id);
const deny = (res, perm) => (!res.ok && res.status === 403 ? { ...res, error: `Access denied. Your role does not have the "${perm}" permission.` } : res);
const qs = (o) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : "";
};

export const CATEGORY = { Unknown: 0, DirectPersonal: 1, LinkedPersonal: 2, NonPersonal: 3 };
export const DECISION = { Pending: 0, InScope: 1, OutOfScope: 2 };
export const TIER = { Low: 0, Medium: 1, High: 2 };
export const STATUS = { Open: 0, Accepted: 1, Rejected: 2 };
export const FIELD_LABEL = {
    0: "Other", 1: "Subject ID (lookup key)", 2: "Name", 3: "Guardian name", 4: "Email", 5: "Phone", 6: "Address", 7: "Date of birth, child check",
    8: "Age", 9: "Gender", 10: "Photo", 11: "Aadhaar", 12: "PAN", 13: "Passport", 14: "Voter ID", 15: "Driving licence", 16: "Govt ID",
    17: "Bank account, sensitive", 18: "Bank IFSC", 19: "UPI", 20: "Payment card", 21: "Health, sensitive", 22: "Caste or religion, sensitive", 23: "Biometric, sensitive",
};

/* ---- Step 2: tables ---- */
export const scanTables = async (dataSourceId) => deny(await apiFetch(`/api/TableInventory/scan/${seg(dataSourceId)}`, { method: "POST", timeoutMs: 120000 }), "DataSource.Manage");
export const getTableInventory = async (dataSourceId) => deny(await apiFetch(`/api/TableInventory${qs({ dataSourceId })}`), "DataSource.View");
export const decideTable = async (id, decision, exclusionReason) =>
    deny(await apiFetch(`/api/TableInventory/${seg(id)}/decision`, { method: "PUT", body: { decision, exclusionReason: exclusionReason?.trim() || null } }), "Mapping.Manage");
export const acceptTableSuggestions = async (dataSourceId) => deny(await apiFetch(`/api/TableInventory/accept-suggestions/${seg(dataSourceId)}`, { method: "POST" }), "Mapping.Manage");

/* ---- Step 3: columns ---- */
export const generateSuggestions = async (dataSourceId, sample = true) => deny(await apiFetch(`/api/ColumnSuggestions/generate/${seg(dataSourceId)}${qs({ sample })}`, { method: "POST", timeoutMs: 180000 }), "Mapping.Manage");
export const getSuggestions = async (dataSourceId) => deny(await apiFetch(`/api/ColumnSuggestions${qs({ dataSourceId })}`), "DataSource.View");
export const acceptSuggestion = async (id, overrides = {}) => deny(await apiFetch(`/api/ColumnSuggestions/${seg(id)}/accept`, { method: "POST", body: overrides }), "Mapping.Manage");
export const rejectSuggestion = async (id, reason) => deny(await apiFetch(`/api/ColumnSuggestions/${seg(id)}/reject`, { method: "POST", body: { reason: reason?.trim() || null } }), "Mapping.Manage");
export const reopenSuggestion = async (id) => deny(await apiFetch(`/api/ColumnSuggestions/${seg(id)}/reopen`, { method: "POST" }), "Mapping.Manage");
export const acceptHighConfidence = async (dataSourceId) => deny(await apiFetch(`/api/ColumnSuggestions/accept-high-confidence/${seg(dataSourceId)}`, { method: "POST" }), "Mapping.Manage");
export const setLookupKey = async (tableScopeId, columnName) => deny(await apiFetch(`/api/ColumnSuggestions/tables/${seg(tableScopeId)}/lookup-key`, { method: "PUT", body: { columnName: columnName.trim() } }), "Mapping.Manage");
export const importSuggestionsCsv = async (dataSourceId, file) => {
    const body = new FormData();
    body.append("file", file);
    return deny(await apiFetch(`/api/ColumnSuggestions/import/${seg(dataSourceId)}`, { method: "POST", body }), "Mapping.Manage");
};

// The export answers with a CSV file, not JSON, so it is fetched directly (the session cookie goes along) and saved by the browser.
export async function downloadSuggestionsCsv(dataSourceId) {
    try {
        const res = await fetch(`${BASE_URL}/api/ColumnSuggestions/export/${seg(dataSourceId)}`, { credentials: "include", cache: "no-store" });
        if (!res.ok) {
            const msg = (await res.json().catch(() => null))?.message;
            return { ok: false, error: res.status === 403 ? 'Access denied. Your role does not have the "DataSource.View" permission.' : msg || `The export failed (${res.status}).` };
        }
        const url = URL.createObjectURL(await res.blob());
        const a = Object.assign(document.createElement("a"), { href: url, download: `kavach-mapping-suggestions-${new Date().toISOString().slice(0, 10)}.csv` });
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return { ok: true };
    } catch {
        return { ok: false, error: "The export could not reach the server." };
    }
}
