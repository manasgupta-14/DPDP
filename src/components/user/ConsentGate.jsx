import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getMyConsent, getPurposes, recordConsent } from "../../api/consent.js";
import { getMyNotices } from "../../api/myNotices.js";
import { getProfile } from "../../auth/authStore.js";
import Alert from "../shared/Alert.jsx";
import Modal from "../shared/Modal.jsx";
import { ghostBtn, panel, primaryBtn } from "../shared/ui.js";
import { NOTICE_LANGUAGES, NOTICE_LOCALE, NOTICE_TEXT } from "../../config/consentNotice.js";
import { CONSENT_STATUS, questionFor } from "../../utils/consent.js";

function Choice({ active, tone, onClick, children }) {
    const on = tone === "allow" ? "border-brand bg-brand text-white" : "border-bad-ink bg-bad-ink text-white";
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={`rounded-lg border px-3.5 py-1.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${active ? on : "border-line bg-surface text-ink-2 hover:border-faint"}`}
        >
            {children}
        </button>
    );
}

const norm = (s) => String(s || "").trim().toLowerCase();

const answeredIn = (latest) => {
    const list = latest?.purposes ?? [];
    return { ids: new Set(list.map((p) => p.purposeId)), names: new Set(list.map((p) => norm(p.name))) };
};
const isAnswered = (purpose, sets) => sets.ids.has(purpose.id) || sets.names.has(norm(purpose.name));

export default function ConsentGate() {
    const userId = getProfile()?.userId;
    const [purposes, setPurposes] = useState([]);
    const [previous, setPrevious] = useState(null);
    const [open, setOpen] = useState(false);
    const [lang, setLang] = useState("en");
    const [versions, setVersions] = useState({});
    const [choices, setChoices] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const saving = useRef(false);
    const t = NOTICE_TEXT.en;
    const notice = versions[lang] ?? versions.en ?? null;

    useEffect(() => {
        if (!userId) return undefined;
        let active = true;
        getPurposes({ includeInactive: true }).then(async (full) => {
            const list = full.ok ? { ...full, data: full.data.filter((p) => p.active) } : full;
            if (!list.ok || list.data.length === 0) return;
            const mine = await getMyConsent(userId, full.data);
            if (!active || !mine.ok) return;
            const latest = mine.data;
            if (latest && latest.status === CONSENT_STATUS.withdrawn) return;
            const answered = answeredIn(latest);
            const pending = list.data.filter((p) => !isAnswered(p, answered));
            if (pending.length === 0) return;
            setPurposes(list.data);
            setPrevious(latest);
            setOpen(true);
        });
        return () => {
            active = false;
        };
    }, [userId]);

    useEffect(() => {
        if (!open) return undefined;
        let active = true;
        const newest = (res) => (res.ok && res.data.length ? [...res.data].sort((x, y) => y.version - x.version)[0] : null);
        const codes = Object.keys(NOTICE_LANGUAGES);
        Promise.all(codes.map((code) => getMyNotices(code))).then((results) => {
            if (!active) return;
            const english = newest(results[0]);
            const found = english ? { en: english } : {};
            codes.slice(1).forEach((code, i) => {
                const n = newest(results[i + 1]);
                if (n && (!english || n.title !== english.title || n.summary !== english.summary)) found[code] = n;
            });
            setVersions(found);
        });
        return () => {
            active = false;
        };
    }, [open]);

    if (!open || purposes.length === 0) return null;

    const answered = answeredIn(previous);
    const pending = purposes.filter((p) => !isAnswered(p, answered));
    const needAnswer = pending.filter((p) => !p.mandatory);

    const choose = (id, value) => {
        setError("");
        setChoices((c) => ({ ...c, [id]: value }));
    };

    const save = async () => {
        if (saving.current) return;
        if (needAnswer.some((p) => !choices[p.id])) {
            setError(t.pickOne);
            return;
        }
        const beforeOf = (p) => (previous?.purposes ?? []).find((x) => x.purposeId === p.id || norm(x.name) === norm(p.name))?.allowed;
        const decisions = purposes.map((p) => ({
            purposeId: p.id,
            allow: p.mandatory ? true : isAnswered(p, answered) ? !!beforeOf(p) : choices[p.id] === "allow",
        }));

        saving.current = true;
        setBusy(true);
        setError("");
        const res = await recordConsent({ dataPrincipalId: userId, decisions, language: NOTICE_LOCALE[lang] });
        saving.current = false;
        setBusy(false);
        if (!res.ok) {
            setError(res.error);
            return;
        }
        setChoices({});
        setOpen(false);
    };

    return (
        <Modal title={t.title} onClose={() => !busy && setOpen(false)}>
            <div className={`${panel} max-h-[88vh] space-y-5 overflow-y-auto p-5 sm:p-6`}>
                <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
                    <div>
                        <h2 className="text-xl font-semibold">{t.title}</h2>
                        {notice && <p className="mt-0.5 text-xs text-muted">{t.version(notice.version)}</p>}
                    </div>
                    {Object.keys(versions).length > 1 && (
                        <div className="flex gap-1.5" role="group" aria-label="Notice language">
                            {Object.keys(versions).map((code) => (
                                <button
                                    key={code}
                                    type="button"
                                    aria-pressed={lang === code}
                                    onClick={() => setLang(code)}
                                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${lang === code ? "bg-brand-soft text-brand-ink" : "text-ink-3 hover:bg-subtle"}`}
                                >
                                    {NOTICE_LANGUAGES[code]}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {notice && (notice.title || notice.summary) && (
                    <div className="rounded-xl border border-line bg-soft p-4">
                        {notice.title && <p className="font-semibold text-ink">{notice.title}</p>}
                        {notice.summary && <p className="mt-1 text-sm text-ink-2">{notice.summary}</p>}
                    </div>
                )}

                <p className="text-sm text-ink-2">{t.intro}</p>

                <div>
                    <h3 className="text-sm font-semibold text-ink">{t.purposes}</h3>
                    <ul className="mt-2 space-y-3">
                        {pending.map((item) => (
                            <li key={item.id} className="rounded-xl border border-line bg-soft p-4">
                                <p className="font-semibold text-ink">{questionFor(item)}</p>
                                {item.description && <p className="mt-1 text-xs leading-5 text-ink-3">{item.description}</p>}
                                {(item.categories.length > 0 || item.processors.length > 0 || item.retention) && (
                                    <dl className="mt-2 space-y-0.5 text-xs text-ink-3">
                                        {item.categories.length > 0 && <div><dt className="inline font-semibold text-ink-2">{t.dataUsed}: </dt><dd className="inline">{item.categories.map((c) => c.name).join(", ")}</dd></div>}
                                        {item.retention && <div><dt className="inline font-semibold text-ink-2">{t.keptFor}: </dt><dd className="inline">{item.retention}</dd></div>}
                                        {item.processors.length > 0 && <div><dt className="inline font-semibold text-ink-2">{t.sharedWith}: </dt><dd className="inline">{item.processors.map((p) => p.name).join(", ")}</dd></div>}
                                    </dl>
                                )}
                                {item.mandatory ? (
                                    <p className="mt-1.5 text-xs text-muted">
                                        <span className="mr-2 inline-flex rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand-ink ring-1 ring-brand/25">{t.required}</span>
                                        {t.requiredNote}
                                    </p>
                                ) : (
                                    <div className="mt-3 flex gap-2" role="group" aria-label={item.name}>
                                        <Choice tone="allow" active={choices[item.id] === "allow"} onClick={() => choose(item.id, "allow")}>{t.allow}</Choice>
                                        <Choice tone="deny" active={choices[item.id] === "deny"} onClick={() => choose(item.id, "deny")}>{t.deny}</Choice>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="space-y-2 text-xs text-ink-3">
                    <p>{t.how}</p>
                    <p>{t.rights}</p>
                    <p className="flex flex-wrap gap-x-4 gap-y-1 font-semibold text-brand-ink">
                        <Link to="/user/consent" onClick={() => setOpen(false)} className="hover:underline">{t.links.consents}</Link>
                        <Link to="/user/privacy" onClick={() => setOpen(false)} className="hover:underline">{t.links.privacy}</Link>
                    </p>
                </div>

                <Alert>{error}</Alert>

                <div className="flex gap-2.5">
                    <button type="button" onClick={save} disabled={busy} className={`${primaryBtn} flex-1`}>{busy ? t.saving : t.save}</button>
                    <button type="button" onClick={() => setOpen(false)} disabled={busy} className={ghostBtn}>{t.later}</button>
                </div>
            </div>
        </Modal>
    );
}
