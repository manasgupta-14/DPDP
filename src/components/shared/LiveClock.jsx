import { greetingFor, useNow } from "../../hooks/useNow.js";
import Icon from "./Icon.jsx";

// Greeting that switches by itself at 12:00 and 17:00.
export function LiveGreeting() {
    const now = useNow(30000);
    return <>{greetingFor(now)}</>;
}

// Current date and time, second by second.
export default function LiveClock({ className = "" }) {
    const now = useNow(1000);
    const date = now.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    const time = now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" });
    return (
        <span className={`inline-flex items-center gap-1.5 ${className}`} title="Your local date and time">
            <Icon name="clock" className="h-3.5 w-3.5" />
            <time dateTime={now.toISOString()} className="tabular-nums">{date} · {time}</time>
        </span>
    );
}

const ago = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 10) return "just now";
    if (s < 60) return `${s} sec ago`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    return `${h} hr ago`;
};

// "Last updated 3 min ago" that keeps counting up.
export function UpdatedAgo({ at }) {
    const now = useNow(10000);
    if (!at) return <span>Loading latest data…</span>;
    return <span title={at.toLocaleString("en-IN")}>Last updated {ago(now.getTime() - at.getTime())}</span>;
}
