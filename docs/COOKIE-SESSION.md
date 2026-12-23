# Cookie session (HttpOnly) - frontend notes

The JWT is stored by the browser in the HttpOnly cookie `kavach_auth_token`. JavaScript cannot read it,
so nothing is kept in localStorage or sessionStorage.

## How it works
1. `POST /api/Auth/verify-otp` -> server sets the cookie.
2. `GET /api/Auth/me` -> server reads the cookie and returns who is signed in. The answer is kept in memory
   (`src/auth/tokenStorage.js`) and read through `getSession()` / `getProfile()` in `src/auth/authStore.js`.
3. `src/main.jsx` calls `restoreSession()` once before the app draws, so a page reload keeps the user signed in.
4. Every request sends the cookie: `credentials: "include"` in `src/api/client.js`, `src/api/reports.js`, `src/i18n/engine.js`.
5. `POST /api/Auth/logout` -> server deletes the cookie; the frontend clears its in-memory session.
6. `api/_lib/auth.js` (the Vercel translate function) now reads the same cookie.

## What `GET /api/Auth/me` must return (JSON, camelCase or PascalCase both work)
Required: userId, email, role, userType, organizationId
Needed by the UI (menus, profile, units) - add these on the server:
- permissions   (array of permission names - without it every permission-based menu is hidden)
- fullName      (profile name / header greeting)
- organizationName
- orgUnitId     (Data Principals page)
- expiresAt     (ISO date or epoch seconds - session timer and "session expired" message)

## Cross-origin rules
- Production: the browser calls the same origin (`/api/...`, Vercel rewrite -> backend), so cookies are first-party.
- Direct calls to another origin: both sides HTTPS, `CorsSettings:AllowedOrigins` = exact frontend URL (no `*`),
  `AllowCredentials()` on, cookie `SameSite=None; Secure`.
