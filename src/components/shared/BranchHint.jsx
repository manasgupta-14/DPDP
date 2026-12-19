import { isOrgWideNow } from "../../auth/access.js";

export default function BranchHint({ className = "mt-2 text-xs text-muted" }) {
    if (isOrgWideNow()) return null;
    return <p className={className}>If you are not assigned to any branch, ask an admin to assign you to one. Without a branch this list stays empty.</p>;
}
