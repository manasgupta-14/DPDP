import { useState } from "react";
import { Link } from "react-router-dom";
import CsvUpload from "../../components/admin/csv/CsvUpload.jsx";
import JobDetail from "../../components/admin/ingestion/JobDetail.jsx";
import AddDataPrincipalModal from "../../components/admin/principals/AddDataPrincipalModal.jsx";
import Alert from "../../components/shared/Alert.jsx";
import { primaryBtn } from "../../components/shared/ui.js";
import { canNow } from "../../auth/access.js";

export default function BulkImport() {
    const [jobId, setJobId] = useState("");
    const [notice, setNotice] = useState("");
    const [addingUser, setAddingUser] = useState(false);
    const canTrack = canNow(["Ingestion.View"]);

    const started = (data) => {
        if (canTrack) return setJobId(data.jobId);
        setNotice(`${data.rowsSent} row(s) sent. ${data.note}`);
    };

    if (jobId) return <JobDetail key={jobId} jobId={jobId} onBack={() => setJobId("")} />;

    return (
        <div className="space-y-6" style={{ animation: "pg-rise .6s ease-out both" }}>
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-[26px] font-bold tracking-tight text-ink sm:text-[28px]">Bulk import</h1>
                    <p className="mt-1.5 max-w-3xl text-[15px] text-ink-3">Bring in people from a CSV file. Check the file first; nothing is saved until you import it.</p>
                </div>
                {canNow(["DataPrincipal.Manage"]) && <button type="button" onClick={() => setAddingUser(true)} className={primaryBtn}>+ Add new user</button>}
            </header>

            {canTrack && (
                <Alert tone="info" action={<Link to="/dashboard/ingestion" className="shrink-0 font-semibold text-brand-ink hover:underline">Open Data ingestion</Link>}>
                    Earlier imports and rejected rows are listed under Data ingestion.
                </Alert>
            )}
            <Alert tone="success">{notice}</Alert>
            {addingUser && <AddDataPrincipalModal onClose={() => setAddingUser(false)} onAdded={(d) => setNotice(`User added${d.referenceId ? ` (${d.referenceId})` : ""}.`)} />}
            {canNow(["Ingestion.Manage"])
                ? <CsvUpload onStarted={started} />
                : <Alert tone="warning">CSV import needs the Manage Ingestion permission.</Alert>}
        </div>
    );
}
