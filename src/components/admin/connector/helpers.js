import { useCallback, useEffect, useMemo, useState } from "react";
import { getDataSources } from "../../../api/connector.js";
import { getDataPrincipal360 } from "../../../api/dataPrincipals.js";
import { canNow } from "../../../auth/access.js";

export const shortId = (id) => (id ? `${String(id).slice(0, 8)}…` : "-");

// id -> { name, ref }. Kept for the whole session so a list never asks twice for the same person.
const PRINCIPALS = new Map();
const MAX_LOOKUPS = 30;

// Shows a person's name instead of a raw ID. Needs DataPrincipal.View; without it (or while loading) the short ID stays.
export function usePrincipalNames(ids) {
    const allowed = canNow(["DataPrincipal.View"]);
    const key = useMemo(() => [...new Set((ids || []).filter(Boolean))].slice(0, MAX_LOOKUPS).join(","), [ids]);
    const [, bump] = useState(0);
    useEffect(() => {
        if (!allowed || !key) return undefined;
        let active = true;
        const missing = key.split(",").filter((id) => !PRINCIPALS.has(id));
        if (!missing.length) return undefined;
        Promise.all(missing.map(async (id) => {
            const res = await getDataPrincipal360(id);
            PRINCIPALS.set(id, res.ok ? { name: res.data.record.name, ref: res.data.record.referenceId } : { name: "", ref: "" });
        })).then(() => { if (active) bump((n) => n + 1); });
        return () => { active = false; };
    }, [allowed, key]);
    return useCallback((id) => {
        const p = PRINCIPALS.get(id);
        if (!p || (!p.name && !p.ref)) return { label: shortId(id), known: false, ref: "" };
        return { label: p.name || p.ref, known: true, ref: p.ref };
    }, []);
}

// Data sources are needed by 4 of the 5 tabs, so each tab loads them with this hook.
export function useDataSources() {
    // Without DataSource.View the list endpoint answers 403, so do not even call it (tabs fall back to names from the API).
    const allowed = canNow(["DataSource.View"]);
    const [state, setState] = useState({ loading: allowed, rows: [], error: "" });
    const load = useCallback(async () => {
        if (!allowed) return;
        setState((s) => ({ ...s, loading: true }));
        const res = await getDataSources();
        setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
    }, [allowed]);
    useEffect(() => {
        let active = true;
        if (!allowed) return undefined;
        getDataSources().then((res) => {
            if (active) setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
        });
        return () => { active = false; };
    }, [allowed]);
    return { ...state, reload: load };
}
