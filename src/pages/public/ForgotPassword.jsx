import { Link, Navigate, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import AuthLayout, { Field, PasswordInput, SubmitButton } from "../../components/public/Authui.jsx";
import { inputClass } from "../../components/public/authStyles.js";
import { homePath, isAuthenticated, requestPasswordResetOtp, resetPassword } from "../../auth/authStore.js";
import { tooManyMessage } from "../../api/client.js";
import { useCooldown } from "../../hooks/useCooldown.js";
import { only, isEmail } from "../../utils/validate.js";

const OTP_LENGTH = 6;
const MIN_PASSWORD = 8; // ResetPasswordDto.NewPassword [MinLength(8)]
const RESEND_SECONDS = 30;

// Backend flow:
// 1) POST /api/Auth/forgot-password { email }                                  -> OTP e-mailed (valid 10 minutes)
// 2) POST /api/Auth/reset-password { email, otp, newPassword, confirmPassword } -> password changed
export default function ForgotPassword() {
    const navigate = useNavigate();
    const [step, setStep] = useState("email");
    const [email, setEmail] = useState("");
    const [emailError, setEmailError] = useState("");
    const [form, setForm] = useState({ otp: "", password: "", confirm: "" });
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState("");
    const [info, setInfo] = useState("");
    const [loading, setLoading] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    const otpRef = useRef(null);
    // 429 from the server: buttons stay shut for Retry-After seconds.
    const wait = useCooldown();
    const limitMsg = tooManyMessage(wait.seconds);
    const shownFormError = wait.active ? limitMsg : formError;
    const shownEmailError = wait.active ? limitMsg : emailError;
    const fail = (result, setMessage) => {
        if (result.retryAfter) {
            wait.start(result.retryAfter);
            setMessage("");
        } else {
            setMessage(result.error);
        }
    };

    useEffect(() => {
        if (cooldown <= 0) return undefined;
        const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
        return () => clearTimeout(t);
    }, [cooldown]);

    useEffect(() => {
        if (step === "reset") otpRef.current?.focus();
    }, [step]);

    const set = (key) => (e) => {
        const value = key === "otp" ? e.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH) : e.target.value;
        setForm((f) => ({ ...f, [key]: value }));
        setErrors((er) => ({ ...er, [key]: undefined }));
        setFormError("");
    };

    // Step 1: ask the backend to e-mail a reset OTP.
    const sendOtp = async (e) => {
        e?.preventDefault();
        const value = email.trim();
        if (!value) return setEmailError("Enter your email address.");
        if (!isEmail(value)) return setEmailError("Enter a valid email address.");
        if (wait.active) return;
        setLoading(true);
        const result = await requestPasswordResetOtp({ email: value });
        setLoading(false);
        if (!result.ok) {
            fail(result, setEmailError);
            return;
        }
        setEmailError("");
        setForm({ otp: "", password: "", confirm: "" });
        setErrors({});
        setFormError("");
        setInfo(result.message);
        setCooldown(RESEND_SECONDS);
        setStep("reset");
    };

    const resend = async () => {
        if (cooldown > 0 || loading || wait.active) return;
        setLoading(true);
        setFormError("");
        const result = await requestPasswordResetOtp({ email });
        setLoading(false);
        if (!result.ok) {
            fail(result, setFormError);
            return;
        }
        setForm((f) => ({ ...f, otp: "" }));
        setInfo(result.message);
        setCooldown(RESEND_SECONDS);
        otpRef.current?.focus();
    };

    const validate = () => {
        const next = {};
        if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(form.otp)) next.otp = `Enter the ${OTP_LENGTH}-digit OTP sent to your email.`;
        if (form.password.length < MIN_PASSWORD) next.password = `Use at least ${MIN_PASSWORD} characters.`;
        if (form.confirm !== form.password) next.confirm = "Passwords do not match.";
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    // Step 2: OTP + new password.
    const onReset = async (e) => {
        e.preventDefault();
        if (wait.active || !validate()) return;
        setLoading(true);
        const result = await resetPassword({ email, otp: form.otp, newPassword: form.password, confirmPassword: form.confirm });
        setLoading(false);
        if (!result.ok) {
            fail(result, setFormError);
            return;
        }
        navigate("/login", { replace: true, state: { passwordReset: true } });
    };

    if (isAuthenticated() && !loading) return <Navigate to={homePath()} replace />;

    const linkBtn = "font-medium text-brand-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:text-muted disabled:no-underline";

    return (
        <AuthLayout
            title={step === "reset" ? "Reset your password" : "Forgot password?"}
            subtitle={step === "reset" ? `Enter the ${OTP_LENGTH}-digit code we sent to ${email.trim()} and choose a new password.` : "Enter your account email and we will send you a one-time password."}
            footer={<>Remembered it? <Link to="/login" className="font-medium text-brand-ink hover:underline">Back to sign in</Link></>}
        >
            {step === "reset" ? (
                <form onSubmit={onReset} noValidate className="space-y-5">
                    {info && !shownFormError && (
                        <div role="status" className="rounded-lg border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-sm text-ok-ink">{info}</div>
                    )}
                    {shownFormError && (
                        <div role="alert" className="rounded-lg border border-bad/30 bg-bad/5 px-3.5 py-2.5 text-sm text-bad-ink">{shownFormError}</div>
                    )}

                    <Field id="otp" label="One-time password (OTP)" error={errors.otp} hint="The code is valid for 10 minutes.">
                        <input
                            id="otp"
                            ref={otpRef}
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={OTP_LENGTH}
                            value={form.otp}
                            onChange={only("digits", set("otp"))}
                            placeholder="------"
                            aria-invalid={!!errors.otp}
                            aria-describedby={errors.otp ? "otp-error" : undefined}
                            className={`${inputClass(errors.otp)} text-center font-mono text-lg tracking-[0.5em]`}
                        />
                    </Field>

                    <Field id="password" label="New password" error={errors.password}>
                        <PasswordInput id="password" value={form.password} onChange={set("password")} error={errors.password} placeholder={`At least ${MIN_PASSWORD} characters`} autoComplete="new-password" />
                    </Field>

                    <Field id="confirm" label="Confirm new password" error={errors.confirm}>
                        <PasswordInput id="confirm" value={form.confirm} onChange={set("confirm")} error={errors.confirm} placeholder="Re-enter your new password" autoComplete="new-password" />
                    </Field>

                    <SubmitButton loading={loading} disabled={wait.active}>{loading ? "Resetting" : wait.active ? `Try again in ${wait.seconds}s` : "Reset password"}</SubmitButton>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <button type="button" onClick={() => { setStep("email"); setFormError(""); setInfo(""); }} disabled={loading} className="font-medium text-ink-2 hover:text-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60">
                            Use a different email
                        </button>
                        <button type="button" onClick={resend} disabled={cooldown > 0 || loading || wait.active} className={linkBtn}>
                            {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                        </button>
                    </div>
                </form>
            ) : (
                <form onSubmit={sendOtp} noValidate className="space-y-5">
                    <Field id="email" label="Work email" error={shownEmailError}>
                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={only("email", (e) => { setEmail(e.target.value); setEmailError(""); })}
                            placeholder="name@company.com"
                            autoComplete="email"
                            aria-invalid={!!shownEmailError}
                            aria-describedby={shownEmailError ? "email-error" : undefined}
                            className={inputClass(shownEmailError)}
                        />
                    </Field>

                    <SubmitButton loading={loading} disabled={wait.active}>{loading ? "Sending OTP" : wait.active ? `Try again in ${wait.seconds}s` : "Send OTP"}</SubmitButton>
                </form>
            )}
        </AuthLayout>
    );
}
