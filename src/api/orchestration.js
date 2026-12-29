import { apiFetch } from "./client.js";

const seg = encodeURIComponent;
const paged = (path, params) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== ""));
    return apiFetch(`${path}?${q}`);
};

// An empty purposeIds list withdraws every purpose.
export const withdrawWithOrchestration = (recordId, { purposeIds = [], reason = "" } = {}) =>
    apiFetch(`/api/webhooks/consent/${seg(recordId)}/withdraw`, { method: "POST", body: { purposeIds, reason: reason.trim() || null } });

export const getDispatches = ({ status = "", page = 1, pageSize = 25 } = {}) => paged("/api/webhooks/dispatches", { status, page, pageSize });
export const getEvidence = (recordId) => apiFetch(`/api/webhooks/consent/${seg(recordId)}/evidence`);
export const getEvaluations = ({ decision = "", page = 1, pageSize = 25 } = {}) => paged("/api/policy/evaluations", { decision, page, pageSize });
export const evaluatePolicy = ({ dataPrincipalId, consentPurposeId }) =>
    apiFetch("/api/policy/evaluate", { method: "POST", body: { dataPrincipalId, consentPurposeId, operation: "Process", requestedBySystem: "UI" } });
