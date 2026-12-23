export const DENIED_PREFIX = "Access denied.";
export const isDenied = (error) => typeof error === "string" && error.startsWith(DENIED_PREFIX);
export const DENIED_MESSAGE = `${DENIED_PREFIX} Your role does not have permission for this. Ask an administrator to add it in Roles & permissions, then sign out and sign in again.`;
export const asDenied = (res) => (res.ok || res.status !== 403 ? res : { ...res, denied: true, error: DENIED_MESSAGE });
