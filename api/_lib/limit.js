// Per-minute limits. With Upstash Redis configured they are shared by every serverless instance;
// without it they are counted in this instance's memory (fine for local dev, weaker on Vercel).
const memory = new Map();

function sweep(now) {
    if (memory.size < 5000) return;
    for (const [k, v] of memory) if (v.resetAt <= now) memory.delete(k);
}

function bump(key, amount, now) {
    const slot = memory.get(key);
    if (!slot || slot.resetAt <= now) {
        const fresh = { count: amount, resetAt: now + 60_000 };
        memory.set(key, fresh);
        return fresh;
    }
    slot.count += amount;
    return slot;
}

async function redisBump(redis, key, amount) {
    const res = await fetch(`${redis.url}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${redis.token}`, "Content-Type": "application/json" },
        body: JSON.stringify([["INCRBY", key, amount], ["EXPIRE", key, 60, "NX"], ["TTL", key]]),
        signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) throw new Error(`redis ${res.status}`);
    const out = await res.json();
    return { count: Number(out?.[0]?.result), retryAfter: Math.max(1, Number(out?.[2]?.result) || 60) };
}

export async function checkLimits(cfg, { id, authed, chars }) {
    const maxReq = authed ? cfg.perMinute.userReq : cfg.perMinute.anonReq;
    const maxChars = authed ? cfg.perMinute.userChars : cfg.perMinute.anonChars;
    const who = `${authed ? "u" : "a"}:${id}`;
    const minute = Math.floor(Date.now() / 60_000);

    if (cfg.redis.url && cfg.redis.token) {
        try {
            const reqs = await redisBump(cfg.redis, `tr:req:${who}:${minute}`, 1);
            const chs = await redisBump(cfg.redis, `tr:chr:${who}:${minute}`, chars);
            if (reqs.count > maxReq || chs.count > maxChars) return { ok: false, retryAfter: Math.max(reqs.retryAfter, chs.retryAfter) };
            return { ok: true };
        } catch (e) {
            console.warn("[translate] Redis limit store unavailable, using memory:", e?.message);
        }
    }

    const now = Date.now();
    sweep(now);
    const reqs = bump(`req:${who}`, 1, now);
    const chs = bump(`chr:${who}`, chars, now);
    if (reqs.count > maxReq || chs.count > maxChars) {
        return { ok: false, retryAfter: Math.max(1, Math.ceil((Math.max(reqs.resetAt, chs.resetAt) - now) / 1000)) };
    }
    return { ok: true };
}
