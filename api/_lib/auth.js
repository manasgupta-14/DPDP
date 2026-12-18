import { createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE_NAME = "kavach_auth_token";

const b64urlToBuffer = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

function readCookie(header, name) {
    for (const part of String(header || "").split(";")) {
        const i = part.indexOf("=");
        if (i < 0) continue;
        if (part.slice(0, i).trim() === name) {
            try {
                return decodeURIComponent(part.slice(i + 1).trim());
            } catch {
                return "";
            }
        }
    }
    return "";
}

// The sign-in token lives in the HttpOnly cookie; an Authorization header is accepted too (scripts, tests).
export function bearer(req) {
    const auth = String(req.headers?.authorization || "");
    if (/^bearer\s+/i.test(auth)) return auth.replace(/^bearer\s+/i, "").trim();
    return readCookie(req.headers?.cookie, COOKIE_NAME);
}

const claim = (payload, ...names) => {
    for (const n of names) if (payload[n] !== undefined && payload[n] !== null && payload[n] !== "") return payload[n];
    return undefined;
};

const sameSecret = (a, b) => a.length === b.length && timingSafeEqual(a, b);

// HS256 check done by hand (no extra package). Returns { id } for a valid, unexpired token, otherwise null.
export function verifyJwt(token, jwt) {
    if (!token || !jwt?.secret) return null;
    const parts = String(token).split(".");
    if (parts.length !== 3) return null;
    try {
        const header = JSON.parse(b64urlToBuffer(parts[0]).toString("utf8"));
        if (header.alg !== "HS256") return null;
        const expected = createHmac("sha256", jwt.secret).update(`${parts[0]}.${parts[1]}`).digest();
        if (!sameSecret(expected, b64urlToBuffer(parts[2]))) return null;

        const payload = JSON.parse(b64urlToBuffer(parts[1]).toString("utf8"));
        const now = Math.floor(Date.now() / 1000);
        if (typeof payload.exp === "number" && payload.exp + 30 < now) return null;
        if (typeof payload.nbf === "number" && payload.nbf - 30 > now) return null;
        if (jwt.issuer && payload.iss !== jwt.issuer) return null;
        if (jwt.audience) {
            const aud = [].concat(payload.aud ?? []);
            if (!aud.includes(jwt.audience)) return null;
        }
        const id = claim(
            payload,
            "sub",
            "nameid",
            "userId",
            "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier",
        );
        return id ? { id: String(id) } : null;
    } catch {
        return null;
    }
}
