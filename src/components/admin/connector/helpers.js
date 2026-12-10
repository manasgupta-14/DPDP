import { useCallback, useEffect, useState } from "react";
import { getDataSources } from "../../../api/connector.js";
import { canNow } from "../../../auth/access.js";

export const shortId = (id) => (id ? `${String(id).slice(0, 8)}…` : "-");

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
