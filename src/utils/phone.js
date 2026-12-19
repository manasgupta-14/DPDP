
export const PHONE_LENGTH = 10;

export function cleanPhoneInput(raw) {
    const text = String(raw ?? "");
    const digits = text.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
    let error = "";
    if (/\D/.test(text)) error = "Only digits 0-9 are allowed. Letters, spaces and symbols cannot be entered.";
    else if (digits.length > PHONE_LENGTH) error = "A mobile number cannot have more than 10 digits.";
    else if (digits && !/^[6-9]/.test(digits)) error = "An Indian mobile number starts with 6, 7, 8 or 9.";
    return { value: digits.slice(0, PHONE_LENGTH), error };
}

export function phoneSubmitError(value, { required = true } = {}) {
    const v = String(value ?? "").trim();
    if (!v) return required ? "Enter a 10 digit mobile number." : "";
    return /^[6-9]\d{9}$/.test(v) ? "" : "Enter a 10 digit Indian mobile number starting with 6, 7, 8 or 9.";
}

export function normalisePhone(stored) {
    const digits = String(stored ?? "").replace(/\D/g, "");
    return (digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits).slice(0, PHONE_LENGTH);
}
