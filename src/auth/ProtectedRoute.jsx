import { useEffect } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { homePath, isAuthenticated, isDataPrincipal } from "./authStore.js";
import { getSessionData, wasSessionExpired } from "./tokenStorage.js";

const MAX_TIMEOUT_MS = 2147483647;

export default function ProtectedRoute({ children, role = "any" }) {
    const location = useLocation();
    const navigate = useNavigate();
    const from = `${location.pathname}${location.search}${location.hash}`;

    useEffect(() => {
        const expiresAt = getSessionData()?.expiresAt;
        if (!expiresAt) return undefined;
        const wait = Math.min(Math.max(expiresAt.getTime() - Date.now(), 0) + 250, MAX_TIMEOUT_MS);
        const timer = setTimeout(() => {
            getSessionData();
            navigate("/login?expired=1", { replace: true, state: { from } });
        }, wait);
        return () => clearTimeout(timer);
    }, [from, navigate]);

    if (!isAuthenticated()) {
        return <Navigate to={wasSessionExpired() ? "/login?expired=1" : "/login"} replace state={{ from }} />;
    }
    if (role === "admin" && isDataPrincipal()) return <Navigate to={homePath()} replace />;
    if (role === "dpo") return <Navigate to={homePath()} replace />;
    if (role === "user" && !isDataPrincipal()) return <Navigate to={homePath()} replace />;
    return children;
}