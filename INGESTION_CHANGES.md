# Frontend changes for the 1 crore ingestion backend

New page: **Data ingestion** (`/dashboard/ingestion`, sidebar > Administration). Built with the existing tokens and helpers
(`panel`, `field`, `primaryBtn`, `Alert`, `StatTile`, `Modal`), so it looks like the rest of the app.

| Tab | What it does | Backend call |
|---|---|---|
| (strip on top) | Pipeline ready / not ready (with the reason), memory slots in use | `GET /api/ingestion/status` |
| Loads | Newest loads with received / added / updated / rejected, auto-refresh while one is running; open one for counters, outcome bar, key position, rejected rows (masked e-mail) | `GET /api/ingestion/jobs`, `/jobs/{id}`, `/jobs/{id}/failures` |
| Load from a database | Pick a connected data source (+ optional schema, table, branch), confirm, start | `POST /api/ingestion/direct-db/start` |
| Systems that push people | Create / revoke keys (secret shown once, with a "I saved it" gate), copy-ready instructions and curl example | `GET/POST/DELETE /api/ingestion/provider-credentials` |

Other edits
* `src/api/ingestion.js`, `src/utils/ingestion.js`, `src/components/admin/ingestion/*`, `src/pages/admin/DataIngestion.jsx` (new)
* `routes/AdminRoutes.jsx`, `routes/lazyPages.js` (route), `config/navigation.js` (menu item, needs `Ingestion.View` or `Ingestion.Manage`)
* `auth/permissionNames.js` (the two new permissions), `api/permissionMap.js` (clear 403 messages)
* `pages/admin/BulkImport.jsx`: a hint that points big loads to Data ingestion

Needed on the server: run the migration, restart once so `Ingestion.View` / `Ingestion.Manage` are seeded, then tick them for the role in Roles & permissions.


## Step 6: API Bridge and webhook keys

* Add / Edit data source: Connector mode has "API Bridge" (`ApiBridge`). Picking it hides host, port, database, read login, write login and trust certificate. The engine stays as information only. Mode cannot be changed in Edit.
* Data sources table: an ApiBridge row shows "Webhook" in Logins, and Health shows Unconfigured, Waiting for data or Healthy from Test connection.
* Data ingestion > Systems that push people: New key now needs a data source (ApiBridge sources only), the list shows the data source name, and the signing secret is shown once with Copy and a warning.
* `POST /api/ingestion/provider-credentials { dataSourceId, name, orgUnitId?, expiresInDays? }`, `GET /api/ingestion/provider-credentials`, `DELETE /api/ingestion/provider-credentials/{id}`.
