import { useState } from "react";
import { previewCsv, startCsv } from "../../../api/csvImport.js";
import { canNow } from "../../../auth/access.js";
import { useDataSources } from "../connector/helpers.js";
import { SourceSelect, lbl } from "../connector/bits.jsx";
import useBranches from "../ingestion/useBranches.js";
import Alert from "../../shared/Alert.jsx";
import { field, ghostBtn, panel, primaryBtn } from "../../shared/ui.js";
import CsvPreview from "./CsvPreview.jsx";

const MAX_BYTES = 25 * 1024 * 1024;

export default function CsvUpload({ onStarted }) {
    const sources = useDataSources();
    const { allowed: canPickBranch, branches } = useBranches();
    const [form, setForm] = useState({ file: null, dataSourceId: "", orgUnitId: "", keyColumn: "" });
    const [preview, setPreview] = useState(null);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");

    const set = (key, value) => {
        setForm((f) => ({ ...f, [key]: value }));
        setPreview(null);
        setError("");
    };

    const run = async (step) => {
        setBusy(step);
        setError("");
        const res = await (step === "preview" ? previewCsv(form) : startCsv(form));
        setBusy("");
        if (!res.ok) return setError(res.error);
        if (step === "preview") return setPreview(res.data);
        onStarted(res.data);
    };

    const tooBig = form.file?.size > MAX_BYTES;
    const needsSource = preview?.needsDataSource && !form.dataSourceId;

    return (
        <section className={`${panel} space-y-4 p-5`}>
            <div className="grid gap-4 sm:grid-cols-2">
                <label className={lbl}>CSV file (up to 25 MB)
                    <input type="file" accept=".csv,text/csv" className={field} disabled={!!busy} onChange={(e) => set("file", e.target.files?.[0] || null)} />
                </label>
                {canNow(["DataSource.View"]) && (
                    <label className={lbl}>Source system (needed if the file has a key column)
                        <SourceSelect value={form.dataSourceId} onChange={(v) => set("dataSourceId", v)} sources={sources.rows} disabled={!!busy} placeholder="None" />
                    </label>
                )}
                {canPickBranch && (
                    <label className={lbl}>Branch
                        <select className={field} value={form.orgUnitId} disabled={!!busy} onChange={(e) => set("orgUnitId", e.target.value)}>
                            <option value="">Whole organisation</option>
                            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                    </label>
                )}
                <label className={lbl}>Key column name (optional)
                    <input className={field} value={form.keyColumn} disabled={!!busy} onChange={(e) => set("keyColumn", e.target.value)} placeholder="For example Univ_Reg_Code" />
                </label>
            </div>
            {tooBig && <Alert>The file is larger than 25 MB. Split it into smaller files.</Alert>}
            {error && <Alert>{error}</Alert>}
            {preview && <CsvPreview data={preview} />}
            {needsSource && <Alert tone="warning">This file has a key column. Choose the source system it came from.</Alert>}
            <div className="flex justify-end gap-2">
                <button type="button" className={ghostBtn} disabled={!form.file || tooBig || !!busy} onClick={() => run("preview")}>{busy === "preview" ? "Checking..." : "Check file"}</button>
                <button type="button" className={primaryBtn} disabled={!preview?.validRows || needsSource || !!busy} onClick={() => run("start")}>{busy === "start" ? "Starting..." : `Import${preview ? ` ${preview.validRows} rows` : ""}`}</button>
            </div>
        </section>
    );
}
