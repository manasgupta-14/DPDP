# Frontend fixes (backend NOT changed)

| File | Fix | Test case |
|---|---|---|
| src/api/imports.js | Pasted CSV now sent as `RawCsvText` (what the backend reads) | ADM-23 |
| src/pages/admin/NoticeEditor.jsx, src/pages/admin/Notices.jsx | Save needs a template ("Select a template to save the notice."); publish needs at least one purpose | ADM-46 (UI side) |
| src/utils/breach.js, components/admin/breach/BoardClock.jsx (new), IncidentTable.jsx, TriageDrawer.jsx | 72-hour Board countdown, red when overdue; starts from discovery date, else from report time | ADM-72, ADM-76, DPDP-04 (UI side) |
| src/utils/executive.js | Compliance score is worked out from the DPDP areas shown; empty areas show "No data" instead of 100% | ADM-01, ADM-03 |
| src/components/admin/users/EditUserModal.jsx | Phone optional on edit (backend does not require it) | ADM-08 observation |
| src/api/privacyRequest.js | Bad customer ID / request type is stopped on the device | API-02, API-03 (UI side) |
| src/pages/admin/RulesActs.jsx | DPO sees the library read-only (no Add / Remove) | DPO-10 |
| vercel.json | Developer's dev-tunnel URL removed; put your real backend host in the placeholder | SEC-08 (frontend part) |
