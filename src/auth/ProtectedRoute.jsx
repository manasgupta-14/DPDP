import { useEffect } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { homePath, isAuthenticated, isDataPrincipal } from "./authStore.js";
import { getSessionData, wasSessionExpired } from "./tokenStorage.js";

const MAX_TIMEOUT_MS = 2147483647;

export default function ProtectedRoute({ children, role = "any" }) {
    const location = useLocation();
    const navigate = useNavigate();
    // Keep the query string and hash too, so the user lands exactly where they were going.
    const from = `${location.pathname}${location.search}${location.hash}`;

    // While the page stays open, sign the user out the moment the token runs out (with the reason).
    useEffect(() => {
        const expiresAt = getSessionData()?.expiresAt;
        if (!expiresAt) return undefined;
        const wait = Math.min(Math.max(expiresAt.getTime() - Date.now(), 0) + 250, MAX_TIMEOUT_MS);
        const timer = setTimeout(() => {
            getSessionData(); // clears the finished session and records why
            navigate("/login?expired=1", { replace: true, state: { from } });
        }, wait);
        return () => clearTimeout(timer);
    }, [from, navigate]);

    if (!isAuthenticated()) {
        return <Navigate to={wasSessionExpired() ? "/login?expired=1" : "/login"} replace state={{ from }} />;
    }
    // "admin" = the staff workspace (/dashboard): open to every non-customer; pages inside are gated by permission.
    if (role === "admin" && isDataPrincipal()) return <Navigate to={homePath()} replace />;
    // The old separate DPO area is retired: a DPO now works in /dashboard with the permissions of the DPO role.
    if (role === "dpo") return <Navigate to={homePath()} replace />;
    // "user" = the customer area: data principals only.
    if (role === "user" && !isDataPrincipal()) return <Navigate to={homePath()} replace />;
    return children;
}