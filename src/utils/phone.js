// Phone number rules used by Add user, Edit user, Add data principal and Edit data principal.
// Only the digits 0-9 are kept, at most 10 of them. Anything else is dropped and a message is
// returned straight away, so the person sees the error while they type or paste.

export const PHONE_LENGTH = 10;

export function cleanPhoneInput(raw) {
    const text = String(raw ?? "");
    const digits = text.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""); // pasted +91 number
    let error = "";
    if (/\D/.test(text)) error = "Only digits 0-9 are allowed. Letters, spaces and symbols cannot be entered.";
    else if (digits.length > PHONE_LENGTH) error = "A mobile number cannot have more than 10 digits.";
    else if (digits && !/^[6-9]/.test(digits)) error = "An Indian mobile number starts with 6, 7, 8 or 9.";
    return { value: digits.slice(0, PHONE_LENGTH), error };
}

// Shown when the person leaves the field or presses Save with a number that is not complete.
export function phoneSubmitError(value, { required = true } = {}) {
    const v = String(value ?? "").trim();
    if (!v) return required ? "Enter a 10 digit mobile number." : "";
    return /^[6-9]\d{9}$/.test(v) ? "" : "Enter a 10 digit Indian mobile number starting with 6, 7, 8 or 9.";
}

// Turns an older stored value such as "+91 98765 43210" into 10 digits for editing.
export function normalisePhone(stored) {
    const digits = String(stored ?? "").replace(/\D/g, "");
    return (digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits).slice(0, PHONE_LENGTH);
}
