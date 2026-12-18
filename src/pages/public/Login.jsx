import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import AuthLayout, { Field, PasswordInput, SubmitButton } from "../../components/public/Authui.jsx";
import { inputClass } from "../../components/public/authStyles.js";
import { getSession, homePath, isAuthenticated, loginUser } from "../../auth/authStore.js";
import { clearSessionExpired, takeReturnTo } from "../../auth/tokenStorage.js";
import { tooManyMessage } from "../../api/client.js";
import { useCooldown } from "../../hooks/useCooldown.js";
import { only, isEmail } from "../../utils/validate.js";


export default function Login() {
    const navigate = useNavigate();
    const location = useLocation();
    const [params] = useSearchParams();
    const sessionExpired = params.get("expired") === "1";
    const [form, setForm] = useState({ email: "", password: "" });
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState("");
    const [loading, setLoading] = useState(false);
    // 429 from the server: keep the button shut for Retry-After seconds and say how long is left.
    const wait = useCooldown();
    const shownError = wait.active ? tooManyMessage(wait.seconds) : formError;
    // The banner is already showing, so the "expired" memory is no longer needed.
    useEffect(() => {
        if (sessionExpired) clearSessionExpired();
    }, [sessionExpired]);

    const set = (key) => (e) => {
        const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
        setForm((f) => ({ ...f, [key]: value }));
        setErrors((er) => ({ ...er, [key]: undefined }));
        setFormError("");
    };

    const validate = () => {
        const next = {};
        if (!form.email.trim()) next.email = "Enter your email address.";
        else if (!isEmail(form.email.trim())) next.email = "Enter a valid email address.";
        if (!form.password) next.password = "Enter your password.";
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const goHome = () => {
        const fallback = homePath(getSession());
        const requested = location.state?.from || takeReturnTo();
        // Only same-site paths ("/x", never "//host") are allowed, so the redirect cannot leave the app.
        const from = typeof requested === "string" && requested.startsWith("/") && !requested.startsWith("//") ? requested : null;
        const allowedFrom = from && (from.startsWith(fallback) || !/^\/(dashboard|dpo|user)(\/|$)/.test(from));
        const target = allowedFrom ? from : fallback;
        navigate(target, { replace: true, state: { justLoggedIn: true } });
    };

    // One step: backend checks the password and sets the session cookie (no OTP on login).
    const onSubmit = async (e) => {
        e.preventDefault();
        if (wait.active || !validate()) return;
        setLoading(true);
        const result = await loginUser(form);
        if (!result.ok) {
            setLoading(false);
            if (result.retryAfter) {
                wait.start(result.retryAfter);
                setFormError("");
            } else {
                setFormError(result.error);
            }
            return;
        }
        // Keep the button busy until the redirect so the sign-in page does not flash.
        goHome();
    };

    if (isAuthenticated() && !loading) return <Navigate to={homePath()} replace />;

    return (
        <AuthLayout
            title="Sign in"
            subtitle="Access your DPDP workspace."
            footer={<>Need access? Contact your organisation administrator.</>}
        >
                <form onSubmit={onSubmit} noValidate className="space-y-5">
                    {sessionExpired && !shownError && (
                        <div role="status" className="rounded-lg border border-warn/30 bg-warn/5 px-3.5 py-2.5 text-sm text-warn-ink">
                            Your session has expired. Please sign in again.
                        </div>
                    )}

                    {location.state?.passwordReset && !shownError && !sessionExpired && (
                        <div role="status" className="rounded-lg border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-sm text-ok-ink">
                            Your password has been reset. Sign in with your new password.
                        </div>
                    )}

                    {shownError && (
                        <div role="alert" className="rounded-lg border border-bad/30 bg-bad/5 px-3.5 py-2.5 text-sm text-bad-ink">
                            {shownError}
                        </div>
                    )}

                    <Field id="email" label="Work email" error={errors.email}>
                        <input
                            id="email"
                            type="email"
                            value={form.email}
                            onChange={only("email", set("email"))}
                            placeholder="name@company.com"
                            autoComplete="email"
                            aria-invalid={!!errors.email}
                            aria-describedby={errors.email ? "email-error" : undefined}
                            className={inputClass(errors.email)}
                        />
                    </Field>

                    <Field id="password" label="Password" error={errors.password}>
                        <PasswordInput id="password" value={form.password} onChange={set("password")} error={errors.password} placeholder="Enter your password" autoComplete="current-password" />
                    </Field>

                    <div className="flex items-center justify-end">
                        <Link to="/forgot-password" className="text-sm font-medium text-brand-ink hover:text-brand-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                            Forgot password?
                        </Link>
                    </div>

                    <SubmitButton loading={loading} disabled={wait.active}>{loading ? "Signing in" : wait.active ? `Try again in ${wait.seconds}s` : "Sign in"}</SubmitButton>
                </form>
        </AuthLayout>
    );
}