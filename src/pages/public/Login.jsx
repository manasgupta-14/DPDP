import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import AuthLayout, { Field, PasswordInput, SubmitButton } from "../../components/public/Authui.jsx";
import { inputClass } from "../../components/public/authStyles.js";
import { getSession, homePath, isAuthenticated, requestLoginOtp, verifyLoginOtp } from "../../auth/authStore.js";
import { clearSessionExpired, takeReturnTo } from "../../auth/tokenStorage.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_LENGTH = 6;
const RESEND_SECONDS = 30;

export default function Login() {
    const navigate = useNavigate();
    const location = useLocation();
    const [params] = useSearchParams();
    const sessionExpired = params.get("expired") === "1";
    const [form, setForm] = useState({ email: "", password: "" });
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState("");
    const [loading, setLoading] = useState(false);
    // Step 2: the OTP the backend emailed after the password was accepted.
    const [step, setStep] = useState("credentials");
    const [otp, setOtp] = useState("");
    const [otpError, setOtpError] = useState("");
    const [info, setInfo] = useState("");
    const [cooldown, setCooldown] = useState(0);
    const otpRef = useRef(null);

    // The banner is already showing, so the "expired" memory is no longer needed.
    useEffect(() => {
        if (sessionExpired) clearSessionExpired();
    }, [sessionExpired]);

    useEffect(() => {
        if (cooldown <= 0) return undefined;
        const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
        return () => clearTimeout(t);
    }, [cooldown]);

    useEffect(() => {
        if (step === "otp") otpRef.current?.focus();
    }, [step]);

    const set = (key) => (e) => {
        const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
        setForm((f) => ({ ...f, [key]: value }));
        setErrors((er) => ({ ...er, [key]: undefined }));
        setFormError("");
    };

    const validate = () => {
        const next = {};
        if (!form.email.trim()) next.email = "Enter your email address.";
        else if (!EMAIL_RE.test(form.email.trim())) next.email = "Enter a valid email address.";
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

    // Step 1: password is checked and the backend emails a 6-digit OTP (valid 5 minutes).
    const onSubmit = async (e) => {
        e.preventDefault();
        if (!validate()) return;
        setLoading(true);
        const result = await requestLoginOtp(form);
        setLoading(false);
        if (!result.ok) {
            setFormError(result.error);
            return;
        }
        setOtp("");
        setOtpError("");
        setInfo(result.message);
        setCooldown(RESEND_SECONDS);
        setStep("otp");
    };

    // Step 2: OTP is verified and the backend returns the token.
    const onVerify = async (e) => {
        e.preventDefault();
        if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(otp)) {
            setOtpError(`Enter the ${OTP_LENGTH}-digit OTP sent to your email.`);
            return;
        }
        setLoading(true);
        const result = await verifyLoginOtp({ email: form.email, otp });
        if (!result.ok) {
            setLoading(false);
            setOtpError(result.error);
            return;
        }
        // Keep the button busy until the redirect so the sign-in page does not flash.
        goHome();
    };

    const resend = async () => {
        if (cooldown > 0 || loading) return;
        setLoading(true);
        setOtpError("");
        const result = await requestLoginOtp(form);
        setLoading(false);
        if (!result.ok) {
            setOtpError(result.error);
            return;
        }
        setOtp("");
        setInfo(result.message);
        setCooldown(RESEND_SECONDS);
        otpRef.current?.focus();
    };

    const backToCredentials = () => {
        setStep("credentials");
        setOtp("");
        setOtpError("");
        setInfo("");
        setForm((f) => ({ ...f, password: "" }));
    };

    if (isAuthenticated() && !loading) return <Navigate to={homePath()} replace />;

    return (
        <AuthLayout
            title={step === "otp" ? "Verify your email" : "Sign in"}
            subtitle={step === "otp" ? `Enter the ${OTP_LENGTH}-digit code we sent to ${form.email.trim()}.` : "Access your DPDP workspace."}
            footer={<>Need access? Contact your organisation administrator.</>}
        >
            {step === "otp" ? (
                <form onSubmit={onVerify} noValidate className="space-y-5">
                    {info && !otpError && (
                        <div role="status" className="rounded-lg border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-sm text-ok-ink">{info}</div>
                    )}
                    {otpError && (
                        <div role="alert" className="rounded-lg border border-bad/30 bg-bad/5 px-3.5 py-2.5 text-sm text-bad-ink">{otpError}</div>
                    )}

                    <Field id="otp" label="One-time password (OTP)" hint="The code is valid for 5 minutes.">
                        <input
                            id="otp"
                            ref={otpRef}
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={OTP_LENGTH}
                            value={otp}
                            onChange={(e) => { setOtp(e.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH)); setOtpError(""); }}
                            placeholder="------"
                            aria-invalid={!!otpError}
                            className={`${inputClass(otpError)} text-center font-mono text-lg tracking-[0.5em]`}
                        />
                    </Field>

                    <SubmitButton loading={loading}>{loading ? "Verifying" : "Verify and sign in"}</SubmitButton>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <button type="button" onClick={backToCredentials} disabled={loading} className="font-medium text-ink-2 hover:text-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60">
                            Use a different account
                        </button>
                        <button type="button" onClick={resend} disabled={cooldown > 0 || loading} className="font-medium text-brand-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:text-muted disabled:no-underline">
                            {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                        </button>
                    </div>
                </form>
            ) : (
                <form onSubmit={onSubmit} noValidate className="space-y-5">
                    {sessionExpired && !formError && (
                        <div role="status" className="rounded-lg border border-warn/30 bg-warn/5 px-3.5 py-2.5 text-sm text-warn-ink">
                            Your session has expired. Please sign in again.
                        </div>
                    )}

                    {location.state?.passwordReset && !formError && !sessionExpired && (
                        <div role="status" className="rounded-lg border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-sm text-ok-ink">
                            Your password has been reset. Sign in with your new password.
                        </div>
                    )}

                    {formError && (
                        <div role="alert" className="rounded-lg border border-bad/30 bg-bad/5 px-3.5 py-2.5 text-sm text-bad-ink">
                            {formError}
                        </div>
                    )}

                    <Field id="email" label="Work email" error={errors.email}>
                        <input
                            id="email"
                            type="email"
                            value={form.email}
                            onChange={set("email")}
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

                    <SubmitButton loading={loading}>{loading ? "Sending OTP" : "Continue"}</SubmitButton>
                </form>
            )}
        </AuthLayout>
    );
}