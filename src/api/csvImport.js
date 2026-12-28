import { apiFetch } from "./client.js";

function send(step, { file, dataSourceId, orgUnitId, keyColumn }) {
    const body = new FormData();
    body.append("file", file);
    if (dataSourceId) body.append("dataSourceId", dataSourceId);
    if (orgUnitId) body.append("orgUnitId", orgUnitId);
    if (keyColumn?.trim()) body.append("keyColumn", keyColumn.trim());
    return apiFetch(`/api/ingestion/csv/${step}`, { method: "POST", body, timeoutMs: 120000 });
}

export const previewCsv = (form) => send("preview", form);
export const startCsv = (form) => send("start", form);
