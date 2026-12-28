import { td, th } from "../connector/bits.jsx";
import Alert from "../../shared/Alert.jsx";

const FIELDS = [["externalReferenceId", "Key"], ["fullName", "Full name"], ["email", "Email"], ["phoneNumber", "Phone"], ["consumerNo", "Consumer no"], ["dateOfBirth", "Date of birth"], ["class", "Class"], ["preferredLocale", "Language"]];

export default function CsvPreview({ data }) {
    const stats = [["Rows", data.totalRows], ["Valid", data.validRows], ["Invalid", data.invalidRows], ["With key", data.rowsWithKey], ["Duplicate keys", data.duplicateKeysInFile]];
    return (
        <div className="space-y-3">
            <dl className="flex flex-wrap gap-x-8 gap-y-2">
                {stats.map(([label, value]) => <div key={label}><dt className="text-xs uppercase tracking-wider text-muted">{label}</dt><dd className="text-xl font-bold text-ink">{value}</dd></div>)}
            </dl>
            <p className="text-sm text-ink-2">{FIELDS.map(([key, label]) => `${label}: ${data.columns?.[key] || "not found"}`).join(" · ")}</p>
            {!!data.unusedColumns?.length && <p className="text-sm text-muted">Ignored columns: {data.unusedColumns.join(", ")}</p>}
            {data.warnings?.map((w) => <Alert key={w} tone="warning">{w}</Alert>)}
            {!!data.problems?.length && (
                <div className="max-h-64 overflow-auto rounded-[10px] border border-line">
                    <table className="w-full">
                        <thead className="bg-subtle"><tr><th className={th}>Row</th><th className={th}>Problem</th></tr></thead>
                        <tbody className="divide-y divide-line">
                            {data.problems.map((p) => <tr key={`${p.rowNumber}-${p.problem}`}><td className={td}>{p.rowNumber}</td><td className={td}>{p.problem}</td></tr>)}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
