import { useCallback, useEffect, useState } from "react";
import { getDataSources } from "../../../api/connector.js";

export const shortId = (id) => (id ? `${String(id).slice(0, 8)}…` : "-");

// Data sources are needed by 4 of the 5 tabs, so each tab loads them with this hook.
export function useDataSources() {
    const [state, setState] = useState({ loading: true, rows: [], error: "" });
    const load = useCallback(async () => {
        setState((s) => ({ ...s, loading: true }));
        const res = await getDataSources();
        setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
    }, []);
    useEffect(() => {
        let active = true;
        getDataSources().then((res) => {
            if (active) setState(res.ok ? { loading: false, rows: res.data, error: "" } : { loading: false, rows: [], error: res.error });
        });
        return () => { active = false; };
    }, []);
    return { ...state, reload: load };
}
