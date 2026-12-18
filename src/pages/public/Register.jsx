import { phoneSubmitError } from "../../utils/phone.js";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import AuthLayout, { Field, PasswordInput, SubmitButton } from "../../components/public/Authui.jsx";
import { inputClass } from "../../components/public/authStyles.js";
import { registerUser, verifyRegistrationOtp } from "../../auth/authStore.js";
import { tooManyMessage } from "../../api/client.js";
import { useCooldown } from "../../hooks/useCooldown.js";
import { only, isEmail, emailError, nameError, textError, addErrors } from "../../utils/validate.js";

const OTP_LENGTH = 6;
const RESEND_SECONDS = 30;

const LEVELS = [
    { label: "Too weak", color: "var(--k-bad)" },
    { label: "Weak", color: "var(--k-bad)" },
    { label: "Fair", color: "var(--k-warn)" },
    { label: "Good", color: "var(--k-brand)" },
    { label: "Strong", color: "var(--k-ok)" },
];

function scorePassword(pw) {
    if (!pw) return 0;
    let score = 0;
    if (pw.length >= 8) score += 1;
    if (pw.length >= 12) score += 1;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
    if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;
    return score;
}

export default function Register() {
    const navigate = useNavigate();
    const [form, setForm] = useState({ name: "", email: "", organisation: "", phone: "", password: "", confirm: "", agree: false });
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState("");
    const [loading, setLoading] = useState(false);
    const [done, setDone] = useState(false);
    // Step 2: the OTP the backend emailed after the details were accepted.
    const [step, setStep] = useState("details");
    const [otp, setOtp] = useState("");
    const [otpError, setOtpError] = useState("");
    const [info, setInfo] = useState("");
    const [cooldown, setCooldown] = useState(0);
    const otpRef = useRef(null);
    // 429 from the server: buttons stay shut for Retry-After seconds.
    const wait = useCooldown();
    const limitMsg = tooManyMessage(wait.seconds);
    const shownFormError = wait.active ? limitMsg : formError;
    const shownOtpError = wait.active ? limitMsg : otpError;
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
        if (step === "otp") otpRef.current?.focus();
    }, [step]);

    const score = useMemo(() => scorePassword(form.password), [form.password]);
    const level = LEVELS[score];

    const set = (key) => (e) => {
        const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
        setForm((f) => ({ ...f, [key]: value }));
        setErrors((er) => ({ ...er, [key]: undefined }));
        setFormError("");
    };

    const validate = () => {
        const next = {};
        if (form.name.trim().length < 2) next.name = "Enter your full name.";
        else if (form.name.trim().length > 100) next.name = "Name can be at most 100 characters.";
        if (!form.organisation.trim()) next.organisation = "Enter your organisation name.";
        else if (form.organisation.trim().length > 150) next.organisation = "Organisation name can be at most 150 characters.";
        if (!form.email.trim()) next.email = "Enter your email address.";
        else if (!isEmail(form.email.trim())) next.email = "Enter a valid email address.";
        if (form.password.length < 8) next.password = "Use at least 8 characters.";
        if (form.confirm !== form.password) next.confirm = "Passwords do not match.";
        if (!form.agree) next.agree = "Please confirm to create your account.";
        addErrors(next, { name: nameError(form.name), organisation: textError(form.organisation, "organisation name", { min: 2 }), phone: phoneSubmitError(form.phone), email: emailError(form.email) });
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    // Step 1: details are checked and the backend emails a 6-digit OTP (valid 5 minutes).
    const onSubmit = async (e) => {
        e.preventDefault();
        if (wait.active || !validate()) return;
        setLoading(true);
        const result = await registerUser(form);
        setLoading(false);
        if (!result.ok) {
            fail(result, setFormError);
            return;
        }
        setOtp("");
        setOtpError("");
        setInfo(result.message);
        setCooldown(RESEND_SECONDS);
        setStep("otp");
    };

    // Step 2: OTP is verified and the backend creates the workspace.
    const onVerify = async (e) => {
        e.preventDefault();
        if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(otp)) {
            setOtpError(`Enter the ${OTP_LENGTH}-digit OTP sent to your email.`);
            return;
        }
        if (wait.active) return;
        setLoading(true);
        const result = await verifyRegistrationOtp({ email: form.email, otp });
        setLoading(false);
        if (!result.ok) {
            fail(result, setOtpError);
            return;
        }
        setDone(true);
        setTimeout(() => navigate("/login"), 1400);
    };

    const resend = async () => {
        if (cooldown > 0 || loading || wait.active) return;
        setLoading(true);
        setOtpError("");
        const result = await registerUser(form);
        setLoading(false);
        if (!result.ok) {
            fail(result, setOtpError);
            return;
        }
        setOtp("");
        setInfo(result.message);
        setCooldown(RESEND_SECONDS);
        otpRef.current?.focus();
    };

    const backToDetails = () => {
        setStep("details");
        setOtp("");
        setOtpError("");
        setInfo("");
    };

    return (
        <AuthLayout
            title={step === "otp" && !done ? "Verify your email" : "Create your account"}
            subtitle={step === "otp" && !done ? `Enter the ${OTP_LENGTH}-digit code we sent to ${form.email.trim()}.` : "Set up your Kavach workspace."}
            footer={
                <>
                    Already have an account?{" "}
                    <Link to="/login" className="font-semibold text-brand-ink hover:text-brand-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                        Sign in
                    </Link>
                </>
            }
        >
            {done ? (
                <div role="status" className="rounded-lg border border-ok/30 bg-ok/5 px-4 py-5 text-center">
                    <p className="text-sm font-semibold text-ok-ink">Account created</p>
                    <p className="mt-1 text-sm text-ink-3">Your workspace is ready. Taking you to sign in.</p>
                </div>
            ) : step === "otp" ? (
                <form onSubmit={onVerify} noValidate className="space-y-5">
                    {info && !shownOtpError && (
                        <div role="status" className="rounded-lg border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-sm text-ok-ink">{info}</div>
                    )}
                    {shownOtpError && (
                        <div role="alert" className="rounded-lg border border-bad/30 bg-bad/5 px-3.5 py-2.5 text-sm text-bad-ink">{shownOtpError}</div>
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

                    <SubmitButton loading={loading} disabled={wait.active}>{loading ? "Verifying" : wait.active ? `Try again in ${wait.seconds}s` : "Verify and create account"}</SubmitButton>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <button type="button" onClick={backToDetails} disabled={loading} className="font-medium text-ink-2 hover:text-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60">
                            Edit details
                        </button>
                        <button type="button" onClick={resend} disabled={cooldown > 0 || loading || wait.active} className="font-medium text-brand-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:text-muted disabled:no-underline">
                            {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                        </button>
                    </div>
                </form>
            ) : (
                <form onSubmit={onSubmit} noValidate className="space-y-5">
                    {shownFormError && (
                        <div role="alert" className="rounded-lg border border-bad/30 bg-bad/5 px-3.5 py-2.5 text-sm text-bad-ink">
                            {shownFormError}
                        </div>
                    )}

                    <Field id="name" label="Full name" error={errors.name}>
                        <input
                            id="name"
                            type="text"
                            value={form.name}
                            onChange={only("name", set("name"))}
                            placeholder="Your full name"
                            autoComplete="name"
                            aria-invalid={!!errors.name}
                            aria-describedby={errors.name ? "name-error" : undefined}
                            className={inputClass(errors.name)}
                        />
                    </Field>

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

                    <Field id="organisation" label="Organisation" error={errors.organisation}>
                        <input
                            id="organisation"
                            type="text"
                            value={form.organisation}
                            onChange={only("org", set("organisation"))}
                            placeholder="Company or institution"
                            autoComplete="organization"
                            aria-invalid={!!errors.organisation}
                            aria-describedby={errors.organisation ? "organisation-error" : undefined}
                            className={inputClass(errors.organisation)}
                        />
                    </Field>

                    <Field id="phone" label="Phone number" error={errors.phone}>
                        <input
                            id="phone"
                            type="tel"
                            value={form.phone}
                            onChange={only("mobile", set("phone"))}
                            placeholder="9876543210" inputMode="numeric"
                            autoComplete="tel"
                            aria-invalid={!!errors.phone}
                            aria-describedby={errors.phone ? "phone-error" : undefined}
                            className={inputClass(errors.phone)}
                        />
                    </Field>

                    <div>
                        <Field id="password" label="Password" error={errors.password}>
                            <PasswordInput id="password" value={form.password} onChange={set("password")} error={errors.password} placeholder="At least 8 characters" autoComplete="new-password" />
                        </Field>
                        {form.password && (
                            <div className="mt-2.5" aria-live="polite">
                                <div className="flex gap-1.5">
                                    {[1, 2, 3, 4].map((i) => (
                                        <span
                                            key={i}
                                            className="h-1 flex-1 rounded-full bg-line transition-colors duration-300"
                                            style={i <= score ? { backgroundColor: level.color } : undefined}
                                        />
                                    ))}
                                </div>
                                <p className="mt-1.5 text-xs" style={{ color: level.color }}>
                                    {level.label}
                                </p>
                            </div>
                        )}
                    </div>

                    <Field id="confirm" label="Confirm password" error={errors.confirm}>
                        <PasswordInput id="confirm" value={form.confirm} onChange={set("confirm")} error={errors.confirm} placeholder="Re-enter your password" autoComplete="new-password" />
                    </Field>

                    <div>
                        <label className="flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed text-ink-2">
                            <input
                                type="checkbox"
                                checked={form.agree}
                                onChange={set("agree")}
                                aria-invalid={!!errors.agree}
                                className="mt-1 h-4 w-4 shrink-0 rounded border-line-strong accent-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                            />
                            <span>I agree to Kavach using my name, email, phone number and organisation to create and manage my workspace account.</span>
                        </label>
                        {errors.agree && (
                            <p role="alert" className="mt-1.5 text-xs text-bad-ink">
                                {errors.agree}
                            </p>
                        )}
                    </div>

                    <SubmitButton loading={loading} disabled={wait.active}>{loading ? "Sending OTP" : wait.active ? `Try again in ${wait.seconds}s` : "Continue"}</SubmitButton>
                </form>
            )}
        </AuthLayout>
    );
}