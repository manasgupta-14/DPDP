// One place for every form rule: what may be typed (only) and what may be submitted (*Error).
// Every *Error function returns "" when the value is fine.

const strip = (bad) => (v) => v.replace(bad, "");

const CLEAN = {
    name: (v) => v.replace(/[^\p{L}\p{M} .'-]/gu, "").replace(/^[\s.'-]+/, "").replace(/ {2,}/g, " ").slice(0, 100),
    org: (v) => v.replace(/[^\p{L}\p{M}\p{N} .,&'()/-]/gu, "").replace(/^\s+/, "").slice(0, 150),
    title: (v) => v.replace(/[<>\t]/g, "").replace(/^\s+/, ""),
    email: (v) => v.replace(/[^A-Za-z0-9._%+@-]/g, "").replace(/^([^@]*@)|@/g, (m, first) => first || "").slice(0, 254),
    mobile: (v) => v.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "").slice(0, 10),
    digits: strip(/\D/g),
    code: (v) => v.toLowerCase().replace(/\s/g, "_").replace(/[^a-z0-9_]/g, ""),
    anyCode: (v) => v.replace(/\s/g, "_").replace(/[^A-Za-z0-9_-]/g, ""),
    identifier: strip(/[^A-Za-z0-9_]/g),
    reference: strip(/[^A-Za-z0-9/_.-]/g),
    key: strip(/[\s'";<>]/g),
    host: strip(/[\s'";<>]/g),
    dbName: strip(/['";<>]/g),
    port: (v) => v.replace(/\D/g, "").slice(0, 5),
    country: (v) => v.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 2),
    hex: (v) => v.replace(/[^#0-9A-Fa-f]/g, "").slice(0, 7),
    url: strip(/[\s<>"]/g),
    guid: (v) => v.replace(/[^0-9A-Fa-f-]/g, "").slice(0, 36),
};

// Wraps an onChange so that characters the field cannot hold never reach the state.
export const only = (rule, onChange) => (e) => {
    const el = e.target;
    const next = CLEAN[rule](el.value);
    if (next !== el.value) el.value = next;
    onChange(e);
};

const EMAIL = /^[A-Za-z0-9_%+-]+(\.[A-Za-z0-9_%+-]+)*@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;
const NAME = /^\p{L}[\p{L}\p{M} .'-]*$/u;
const LETTERS = /\p{L}.*\p{L}/su;
const trim = (v) => String(v ?? "").trim();

export const isEmail = (v) => trim(v).length <= 254 && EMAIL.test(trim(v));

export function emailError(value, { required = true } = {}) {
    if (!trim(value)) return required ? "Enter an email address." : "";
    return isEmail(value) ? "" : "Enter a valid email address, for example name@example.com.";
}

export function nameError(value, label = "full name", { required = true } = {}) {
    const v = trim(value);
    if (!v) return required ? `Enter the ${label}.` : "";
    return NAME.test(v) && LETTERS.test(v) && v.length <= 100 ? "" : "Use letters only (spaces, . ' - allowed), at least 2 letters.";
}

// Titles, subjects and descriptions: long enough and actually containing words.
export function textError(value, label, { min = 3, required = true } = {}) {
    const v = trim(value);
    if (!v) return required ? `Enter the ${label}.` : "";
    if (v.length < min) return `The ${label} needs at least ${min} characters.`;
    return LETTERS.test(v) ? "" : `The ${label} must contain words, not only numbers or symbols.`;
}

export function urlError(value) {
    const v = trim(value);
    if (!v) return "";
    try {
        const url = new URL(v);
        if (/^https?:$/.test(url.protocol) && url.hostname.includes(".")) return "";
    } catch {
        // falls through to the message
    }
    return "Enter a full link, for example https://example.com/page.";
}

// Adds only real messages, so Object.keys(errors).length stays meaningful.
export function addErrors(errors, checks) {
    for (const [key, message] of Object.entries(checks)) if (message && !errors[key]) errors[key] = message;
    return errors;
}

export const firstError = (...messages) => messages.find(Boolean) || "";
