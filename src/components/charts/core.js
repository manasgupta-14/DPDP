import { useEffect, useRef, useState } from "react";

export const C = {
    brand: "var(--kc-1)",
    teal: "var(--kc-2)",
    amber: "var(--kc-3)",
    red: "var(--kc-4)",
    violet: "var(--kc-5)",
    sky: "var(--kc-6)",
    pink: "var(--kc-7)",
    lime: "var(--kc-8)",
    indigo: "var(--kc-9)",
    orange: "var(--kc-10)",
    ok: "var(--kc-ok)",
    warn: "var(--kc-warn)",
    bad: "var(--kc-bad)",
    track: "var(--k-track)",
    muted: "var(--k-faint)",
};

export const SERIES = [C.brand, C.teal, C.amber, C.red, C.violet, C.sky];

export const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, Number(v) || 0));

export const fmtNum = (v) => Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 1 });

export function useInView({ replay = true, threshold = 0.25 } = {}) {
    const ref = useRef(null);
    const noObserver = typeof IntersectionObserver === "undefined";
    const [inView, setInView] = useState(noObserver);
    useEffect(() => {
        const el = ref.current;
        if (!el || noObserver) return undefined;
        const io = new IntersectionObserver(
            ([e]) => {
                if (e.isIntersecting) setInView(true);
                else if (replay && e.intersectionRatio === 0) setInView(false);
            },
            { threshold: [0, threshold] },
        );
        io.observe(el);
        return () => io.disconnect();
    }, [replay, threshold, noObserver]);
    return [ref, inView];
}

export function useCountUp(value, active, duration = 1100) {
    const target = Number(value) || 0;
    const [shown, setShown] = useState(0);
    const skip = typeof window !== "undefined" && !!window.matchMedia?.("(max-width: 1023px), (pointer: coarse), (prefers-reduced-motion: reduce)").matches;
    useEffect(() => {
        if (!active || skip) return undefined;
        let raf = 0;
        const start = performance.now();
        const tick = (now) => {
            const t = Math.max(0, Math.min(1, (now - start) / duration));
            const eased = 1 - Math.pow(1 - t, 3);
            setShown(target * eased);
            if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [target, active, duration, skip]);
    if (skip) return active ? target : 0;
    return active ? shown : 0;
}

export const BAR3D = [C.brand, C.violet, C.teal, C.amber, C.pink, C.lime, C.orange, C.sky];
