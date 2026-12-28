import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import TipBody from "./TipBody.jsx";

const isTouchDevice = () => typeof window !== "undefined" && !!window.matchMedia?.("(hover: none), (pointer: coarse)").matches;

export function useAutoClear(active, clear, holderRef, delay = 2600) {
    useEffect(() => {
        if (!active || !isTouchDevice()) return undefined;
        const timer = setTimeout(clear, delay);
        const onOutside = (e) => {
            const holder = holderRef?.current;
            if (!holder || !holder.contains(e.target)) clear();
        };
        const onScroll = () => clear();
        document.addEventListener("touchstart", onOutside, { passive: true });
        document.addEventListener("mousedown", onOutside);
        window.addEventListener("scroll", onScroll, { passive: true, capture: true });
        return () => {
            clearTimeout(timer);
            document.removeEventListener("touchstart", onOutside);
            document.removeEventListener("mousedown", onOutside);
            window.removeEventListener("scroll", onScroll, { capture: true });
        };
    }, [active, clear, holderRef, delay]);
}

export function useFloatTip() {
    const [pos, setPos] = useState(null);
    const holder = useRef(null);
    const clear = useCallback(() => setPos(null), []);
    useAutoClear(pos, clear, holder);
    const at = (e, x, y) => {
        holder.current = e.currentTarget;
        setPos({ x, y });
    };
    const bind = {
        onMouseMove: (e) => at(e, e.clientX, e.clientY),
        onMouseLeave: clear,
        onTouchStart: (e) => {
            const t = e.touches?.[0];
            if (t) at(e, t.clientX, t.clientY);
        },
        onTouchMove: (e) => {
            const t = e.touches?.[0];
            if (t) at(e, t.clientX, t.clientY);
        },
        onTouchCancel: clear,
    };
    const render = (content) => {
        if (!pos || !content || typeof document === "undefined") return null;
        const vw = window.innerWidth;
        const width = Math.min(220, vw - 16);
        const left = Math.max(8, Math.min(pos.x + 14 + width > vw ? pos.x - width - 14 : pos.x + 14, vw - width - 8));
        const top = Math.max(8, pos.y - 12);
        const style = { position: "fixed", left, top, maxWidth: width, pointerEvents: "none", transform: "translateY(-100%)" };
        return createPortal(createElement("div", { className: "kc-tip kc-tip-float", style, role: "tooltip" }, createElement(TipBody, content)), document.body);
    };
    return [bind, render, pos];
}
