import { useState } from "react";
import { submitVersion } from "../../../api/mappingVersions.js";
import Alert from "../../shared/Alert.jsx";
import Modal from "../../shared/Modal.jsx";
import { field, ghostBtn, panel, primaryBtn } from "../../shared/ui.js";
import { lbl } from "./bits.jsx";

export default function SubmitModal({ dataSourceId, onClose, onSubmitted }) {
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [problems, setProblems] = useState(null);

    const submit = async () => {
        setBusy(true);
        setError("");
        setProblems(null);
        const res = await submitVersion(dataSourceId, note);
        setBusy(false);
        if (!res.ok) {
            if (res.errors || res.warnings) setProblems({ errors: res.errors || [], warnings: res.warnings || [] });
            else setError(res.error);
            return;
        }
        onSubmitted(res.data);
    };

    return (
        <Modal title="Submit mappings for approval" onClose={() => !busy && onClose()}>
            <div className={`${panel} space-y-4 p-5 sm:p-6`}>
                <div className="pr-8">
                    <h2 className="text-lg font-semibold">Submit mappings for approval</h2>
                    <p className="mt-1 text-sm text-ink-3">This freezes the current column mappings as a new version and sends it to an approver. Erasure jobs keep running on the last approved version until this one is decided.</p>
                </div>
                {problems && (
                    <div className="space-y-2">
                        {problems.errors.length > 0 && <Alert>{problems.errors.length === 1 ? problems.errors[0] : <ul className="list-disc pl-4">{problems.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}</Alert>}
                        {problems.warnings.length > 0 && <Alert tone="warning">{problems.warnings.length === 1 ? problems.warnings[0] : <ul className="list-disc pl-4">{problems.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}</Alert>}
                    </div>
                )}
                <Alert>{error}</Alert>
                <label className={lbl}>Note for the approver (optional)
                    <textarea value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} rows={3} maxLength={500} className={field} />
                </label>
                <div className="flex justify-end gap-2.5">
                    <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>Cancel</button>
                    <button type="button" onClick={submit} disabled={busy} className={primaryBtn}>{busy ? "Submitting..." : "Submit"}</button>
                </div>
            </div>
        </Modal>
    );
}
