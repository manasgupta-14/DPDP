import { createHmac, timingSafeEqual } from "node:crypto";

const HMAC = { HS256: "sha256", HS384: "sha384", HS512: "sha512" };
const CLAIM_ID = "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier";

const fromB64Url = (s) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

// Verifies the SAME JWT your ASP.NET backend issues (HS256, JwtSettings:SecurityKey/Issuer/Audience).
// Returns { id } or null. Never throws.
export function verifyJwt(token, { secret, issuer, audience }) {
    try {
        if (!token || !secret) return null;
        const parts = String(token).split(".");
        if (parts.length !== 3) return null;

        const header = JSON.parse(fromB64Url(parts[0]).toString("utf8"));
        const algo = HMAC[header.alg];
        if (!algo) return null; // rejects "none" and any asymmetric alg

        const expected = createHmac(algo, secret).update(`${parts[0]}.${parts[1]}`).digest();
        const given = fromB64Url(parts[2]);
        if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

        const p = JSON.parse(fromB64Url(parts[1]).toString("utf8"));
        const now = Math.floor(Date.now() / 1000);
        if (typeof p.exp !== "number" || p.exp <= now) return null;
        if (typeof p.nbf === "number" && p.nbf > now + 5) return null;
        if (issuer && p.iss !== issuer) return null;
        if (audience && ![].concat(p.aud ?? []).includes(audience)) return null;

        const id = p[CLAIM_ID] || p.sub || p.nameid;
        return id ? { id: String(id) } : null;
    } catch {
        return null;
    }
}

export const SESSION_COOKIE = "kavach_auth_token";

// The browser now sends the session as an HttpOnly cookie (same origin), so read it from there.
// A Bearer header is still accepted for server-to-server calls and tests.
export function bearer(req) {
    const h = req.headers.authorization || "";
    if (/^Bearer\s+/i.test(h)) return h.replace(/^Bearer\s+/i, "").trim();
    const cookies = String(req.headers.cookie || "").split(";");
    for (const part of cookies) {
        const i = part.indexOf("=");
        if (i > 0 && part.slice(0, i).trim() === SESSION_COOKIE) {
            try {
                return decodeURIComponent(part.slice(i + 1).trim());
            } catch {
                return "";
            }
        }
    }
    return "";
}
