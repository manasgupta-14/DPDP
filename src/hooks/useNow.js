import { useEffect, useState } from "react";

// A "now" that ticks by itself. Only the small component that calls it re-renders, never the whole page.
export function useNow(intervalMs = 1000) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const tick = () => setNow(new Date());
        const id = setInterval(tick, intervalMs);
        const onVisible = () => document.visibilityState === "visible" && tick();
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            clearInterval(id);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [intervalMs]);
    return now;
}

export const greetingFor = (date) => {
    const h = date.getHours();
    return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
