export const SOURCE_LANG = "en-IN";

export const TARGET_LANGS = new Set([
    "hi-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN", "as-IN",
    "brx-IN", "doi-IN", "kok-IN", "ks-IN", "mai-IN", "mni-IN", "ne-IN", "sa-IN", "sat-IN", "sd-IN", "ur-IN",
]);

export const LIMITS = {
    maxBodyBytes: 256 * 1024,
    maxTexts: 50,
    maxTextChars: 2000,
    maxTotalChars: 20000,
};

const num = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : fallback;
};

const list = (v) => String(v || "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);

export function readConfig(env = process.env) {
    return {
        apiKey: String(env.SARVAM_API_KEY || "").trim(),
        model: String(env.SARVAM_MODEL || "sarvam-translate:v1").trim(),
        jwt: {
            secret: String(env.JWT_SECRET || ""),
            issuer: String(env.JWT_ISSUER || ""),
            audience: String(env.JWT_AUDIENCE || ""),
        },
        allowAnonymous: String(env.TRANSLATE_ALLOW_ANONYMOUS ?? "true").toLowerCase() !== "false",
        allowedOrigins: list(env.TRANSLATE_ALLOWED_ORIGINS),
        redis: {
            url: String(env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, ""),
            token: String(env.UPSTASH_REDIS_REST_TOKEN || ""),
        },
        perMinute: {
            userReq: num(env.TRANSLATE_USER_REQ_PER_MIN, 40),
            userChars: num(env.TRANSLATE_USER_CHARS_PER_MIN, 30000),
            anonReq: num(env.TRANSLATE_ANON_REQ_PER_MIN, 20),
            anonChars: num(env.TRANSLATE_ANON_CHARS_PER_MIN, 10000),
        },
    };
}
