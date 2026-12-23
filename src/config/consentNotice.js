export const NOTICE_LOCALE = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };

export const NOTICE_LANGUAGES = { en: "English", hi: "Hindi", mr: "Marathi" };

export const NOTICE_TEXT = {
    en: {
        label: "English",
        title: "Your privacy choices",
        intro: "Your organisation would like your permission to use your personal details, such as your name, phone number and email address. Each item below is separate. If you choose \"Don't allow\", that detail will not be used and will not be shared. Choosing \"Don't allow\" will not stop you from using this dashboard.",
        required: "Required",
        requiredNote: "Needed to run your account, so this is always on.",
        purposes: "Purposes",
        allow: "Allow",
        deny: "Don't allow",
        retention: (days) => `Kept for ${days} days`,
        how: "If you don't allow a purpose, your data will not be used for it. You can change your mind at any time from My Consents, and withdrawing is as easy as giving consent.",
        rights: "You can also ask to access, correct or erase your data, or raise a grievance, from Privacy settings. If you are not satisfied, you may complain to the Data Protection Board of India.",
        links: { consents: "Open My Consents", privacy: "Open Privacy settings" },
        save: "Save my choices",
        saving: "Saving...",
        later: "Decide later",
        pickOne: "Choose Allow or Don't allow for every item.",
        dataUsed: "Data used",
        keptFor: "Kept for",
        sharedWith: "Shared with",
        version: (v) => `Privacy notice v${v}`,
    },
};

export function languageLabel(code) {
    if (!code) return "";
    const c = String(code).toLowerCase();
    if (c.startsWith("hi")) return `Hindi (${code})`;
    if (c.startsWith("en")) return `English (${code})`;
    if (c.startsWith("mr")) return `Marathi (${code})`;
    return String(code);
}
