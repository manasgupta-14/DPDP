import { Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import TechBackdrop from "../components/shared/TechBackdrop.jsx";
import PageLoader from "../components/shared/PageLoader.jsx";
import { ADMIN_REGISTER_ENABLED } from "../auth/authStore.js";
import adminRoutes from "./AdminRoutes.jsx";
import dpoRoutes from "./DpoRoutes.jsx";
import userRoutes from "./UserRoutes.jsx";
import { ForgotPassword, Home, Login, PublicLayout, Register } from "./lazyPages.js";

export default function AppRoutes() {
    const { pathname } = useLocation();
    const area = /^\/(dashboard|dpo|user)(\/|$)/.test(pathname) ? "app" : "site";
    useEffect(() => {
        document.documentElement.dataset.area = area;
    }, [area]);
    return (
        <>
        <TechBackdrop />
        <Suspense fallback={<PageLoader />}>
        <Routes>
            <Route element={<PublicLayout />}>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/register" element={<Navigate to="/login" replace />} />
                {ADMIN_REGISTER_ENABLED && <Route path="/admin/register" element={<Register />} />}
            </Route>

            <Route path="/admin/imports" element={<Navigate to="/dashboard/imports" replace />} />

            {adminRoutes()}
            {dpoRoutes()}
            {userRoutes()}

            <Route path="/my-tasks" element={<Navigate to="/user/tasks" replace />} />
            <Route path="/my-security-reports" element={<Navigate to="/user/reports" replace />} />

            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </>
    );
}
