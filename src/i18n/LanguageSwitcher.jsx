import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LANGUAGES, SOURCE_LANG, langByCode } from "./languages.js";
import { useLanguage } from "./useLanguage.js";

const MENU_W = 272;
const GAP = 8;
const EDGE = 8;

export default function LanguageSwitcher({ className = "", align = "right" }) {
    const { lang, busy, error, setLanguage } = useLanguage();
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState(null);
    const box = useRef(null);
    const btn = useRef(null);
    const menu = useRef(null);
    const current = langByCode(lang);

    const place = useCallback(() => {
        const el = btn.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const vh = window.innerHeight;
        const width = Math.min(MENU_W, vw - EDGE * 2);
        const wanted = align === "right" ? r.right - width : r.left;
        const left = Math.max(EDGE, Math.min(wanted, vw - width - EDGE));
        const top = r.bottom + GAP;
        setPos({ left, top, width, maxH: Math.max(180, vh - top - EDGE) });
    }, [align]);

    useLayoutEffect(() => {
        if (open) place();
    }, [open, place]);

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => {
            if (box.current?.contains(e.target) || menu.current?.contains(e.target)) return;
            setOpen(false);
        };
        const onKey = (e) => e.key === "Escape" && setOpen(false);
        document.addEventListener("mousedown", onDown);
        document.addEventListener("touchstart", onDown, { passive: true });
        document.addEventListener("keydown", onKey);
        window.addEventListener("resize", place);
        window.addEventListener("scroll", place, { passive: true, capture: true });
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("touchstart", onDown);
            document.removeEventListener("keydown", onKey);
            window.removeEventListener("resize", place);
            window.removeEventListener("scroll", place, true);
        };
    }, [open, place]);

    return (
        <div ref={box} translate="no" data-native-select className={`pg-lang relative shrink-0 ${className}`}>
            <button
                ref={btn}
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label="Change language"
                title="Language / भाषा"
                className="pg-lang-btn inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-sm font-semibold text-ink-2 transition hover:border-brand hover:text-brand-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18M12 3c2.6 2.8 3.9 5.8 3.9 9S14.6 18.2 12 21c-2.6-2.8-3.9-5.8-3.9-9S9.4 5.8 12 3z" />
                </svg>
                <span className="pg-lang-label hidden max-w-[6rem] truncate xl:inline">{current.native}</span>
                {busy && <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-label="Translating" />}
            </button>

            {open && pos && typeof document !== "undefined" &&
                createPortal(
                    <div
                        ref={menu}
                        translate="no"
                        data-native-select
                        className="pg-lang-menu overflow-hidden rounded-xl border border-line bg-surface shadow-xl"
                        style={{ position: "fixed", left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxH, zIndex: 200 }}
                    >
                        <ul role="listbox" aria-label="Languages" className="pg-lang-list overflow-y-auto overscroll-contain py-1" style={{ maxHeight: Math.max(120, pos.maxH - 64) }}>
                            {LANGUAGES.map((l) => (
                                <li key={l.code} role="option" aria-selected={l.code === lang}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setLanguage(l.code);
                                            setOpen(false);
                                        }}
                                        className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition hover:bg-soft ${l.code === lang ? "font-semibold text-brand-ink" : "text-ink-2"}`}
                                    >
                                        <span className="min-w-0 truncate">{l.native}</span>
                                        <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                                            {l.code !== SOURCE_LANG && l.label}
                                            {l.code === lang && <span aria-hidden="true">&#10003;</span>}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <p className="border-t border-line px-3.5 py-2 text-[11px] leading-4 text-muted">
                            Machine translation by Sarvam AI. English text is the official version.
                        </p>
                        {error && <p role="alert" className="border-t border-line bg-bad-soft px-3.5 py-2 text-xs text-bad-ink">{error}</p>}
                    </div>,
                    document.body,
                )}
        </div>
    );
}
