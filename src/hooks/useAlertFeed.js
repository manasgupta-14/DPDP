import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { markFromPath, setOpenItems, useNewItems } from "../utils/newItems.js";

export const ALERTS_CHANGED = "kv:alerts-changed";
export const refreshAlerts = () => window.dispatchEvent(new Event(ALERTS_CHANGED));

const EMPTY = { items: [], all: [] };

export default function useAlertFeed(fetcher, { interval = 30000, events = [] } = {}) {
    const { pathname } = useLocation();
    const [feed, setFeed] = useState(EMPTY);
    const stamp = useRef(0);
    const run = useRef(0);
    const newItems = useNewItems();
    const extra = events.join("|");

    const refresh = useCallback(async () => {
        const mine = ++run.current;
        stamp.current = Date.now();
        const res = await fetcher();
        if (mine !== run.current) return;
        setFeed(res);
        setOpenItems(res.all);
        markFromPath(window.location.pathname);
    }, [fetcher]);

    useEffect(() => {
        refresh();
        const timer = setInterval(() => {
            if (document.visibilityState === "visible") refresh();
        }, interval);
        // Coming back to the tab refreshes, but not more than once every 15 seconds.
        const onVisible = () => {
            if (document.visibilityState === "visible" && Date.now() - stamp.current > 15000) refresh();
        };
        const names = [ALERTS_CHANGED, ...(extra ? extra.split("|") : [])];
        names.forEach((n) => window.addEventListener(n, refresh));
        window.addEventListener("focus", onVisible);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            run.current += 1;
            clearInterval(timer);
            names.forEach((n) => window.removeEventListener(n, refresh));
            window.removeEventListener("focus", onVisible);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [refresh, interval, extra]);

    useEffect(() => {
        markFromPath(pathname);
        if (Date.now() - stamp.current < 8000) return undefined;
        const t = setTimeout(refresh, 600);
        return () => clearTimeout(t);
    }, [pathname, refresh]);

    const items = feed.items.map((n) => ({ ...n, unseen: !newItems.isSeenKey(n.kind, n.key) })).filter((n) => n.unseen);
    return { items, unseen: items.length, total: items.length, all: feed.all, refresh };
}
