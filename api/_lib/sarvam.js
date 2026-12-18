import { SOURCE_LANG } from "./config.js";

const ENDPOINT = "https://api.sarvam.ai/translate";
const PARALLEL = 5;
const TIMEOUT_MS = 20_000;

async function translateOne(cfg, text, target) {
    const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "api-subscription-key": cfg.apiKey },
        body: JSON.stringify({
            input: text,
            source_language_code: SOURCE_LANG,
            target_language_code: target,
            model: cfg.model,
            mode: "formal",
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
        let detail = "";
        try {
            const j = await res.json();
            detail = j?.error?.message || j?.message || JSON.stringify(j).slice(0, 200);
        } catch {
            // body was not JSON
        }
        throw Object.assign(new Error(detail || `Sarvam answered ${res.status}`), { status: res.status });
    }
    const data = await res.json();
    const out = data?.translated_text;
    if (typeof out !== "string" || !out.trim()) throw Object.assign(new Error("Empty translation"), { status: 502 });
    return out;
}

// One call per text (Sarvam translates a single input). results[i] is "" when that text failed, so the page keeps English for it.
export async function translateMany(cfg, texts, target) {
    const results = new Array(texts.length).fill("");
    const errors = [];
    let next = 0;
    const worker = async () => {
        while (next < texts.length) {
            const i = next++;
            try {
                results[i] = await translateOne(cfg, texts[i], target);
            } catch (e) {
                errors.push({ index: i, status: e?.status ?? 0, message: e?.name === "TimeoutError" ? "Sarvam timed out" : String(e?.message || e) });
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, texts.length) }, worker));
    return { results, errors };
}
