import { useCallback, useEffect, useState } from "react";

// A countdown in whole seconds. start(60) makes "seconds" count 60, 59, ... 0, then it stops by itself.
// Used to keep a button shut for as long as the server said (HTTP 429 + Retry-After).
export function useCooldown() {
    const [until, setUntil] = useState(0);
    const [seconds, setSeconds] = useState(0);

    useEffect(() => {
        if (!until) return undefined;
        const tick = () => {
            const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
            setSeconds(left);
            if (left === 0) setUntil(0);
        };
        tick();
        const id = setInterval(tick, 500);
        return () => clearInterval(id);
    }, [until]);

    const start = useCallback((secs) => {
        const n = Math.max(1, Math.ceil(Number(secs) || 60));
        setSeconds(n);
        setUntil(Date.now() + n * 1000);
    }, []);

    return { seconds, active: seconds > 0, start };
}
