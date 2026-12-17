import { useEffect, useState } from "react";
import { getOrgHierarchy } from "../../../api/orgUnit.js";
import { canNow } from "../../../auth/access.js";
import { flatten } from "../../../utils/orgUnit.js";

// Branch (org unit) choices for "put the new people in this branch". Hidden when the role cannot view org units.
export default function useBranches() {
    const allowed = canNow(["OrgUnit.View"]);
    const [branches, setBranches] = useState([]);

    useEffect(() => {
        let active = true;
        if (!allowed) return undefined;
        getOrgHierarchy().then((res) => {
            if (active && res.ok) setBranches(flatten(res.data).filter((u) => u.active));
        });
        return () => {
            active = false;
        };
    }, [allowed]);

    return { allowed, branches };
}
