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

## Step 7: endpoint, signing secret, WaitingForSource

* ApiBridge Add/Edit form: "Endpoint address" (`apiBridgeEndpointUrl`), must start with https://.
* "Signing secret banao" calls `POST /api/DataSources/{id}/api-bridge/secret`; the secret is shown once with Copy and a warning. The list shows "Secret set" or "Secret missing" from `hasApiBridgeSecret`.
* Test Connection warnings (endpoint or secret missing) show in a yellow box.
* Compliance step status 6 = WaitingForSource: blue badge "Waiting for the source system to respond", with the step's `errorSanitized` message.
* Dry run: ApiBridge sources show `linkedKeys` and the `note`; mapping version is not used there.

## Step 8: add many databases from one server

* Add Data Source has a second path, "Choose databases from a server": engine, host, port, read login and certificate checkbox, then "Find databases" (`POST /api/DataSources/discover-databases`). Databases already added show "Already added: {alreadyAddedAs}" with the checkbox off. Each picked database can get its own source name and branch.
* "Add selected" calls `POST /api/DataSources/bulk`. Each row shows its result, then Test Connection runs on every new source.
* Data sources list: every Direct DB source has "Add more from this server" (opens the same page with `?from={id}`; discover and bulk then send `fromDataSourceId`, so no password is asked again). "Group by server" groups the list by host and port.

## Step 9: UI brief

* Webhook keys: Rotate (`POST /api/ingestion/provider-credentials/{id}/rotate`) with a confirm that the old secret stops at once; the new secret is shown once. Rotate is hidden for revoked keys and without Ingestion.Manage.
* Integration guide: X-Kavach-Timestamp, signature `sha256=` + HMAC of `<timestamp>.<body>`, answer codes (202, 401, 400, 429, 503), outbound note and docs link. Also inside the ApiBridge Edit form.
* API Bridge source: "Create / Rotate signing secret" label follows `hasApiBridgeSecret`; a missing secret shows a warning that erasure and DSAR cannot be sent.
* Compliance jobs: WaitingForSource hint (rechecks every few minutes, gives up after 7 days); ApiBridge steps say "Confirmed by source system" instead of Verified; certificate note for API Bridge jobs.
* Direct DB load lists only DirectTls sources whose health is Healthy.

## Memory boxes

* "Waiting in memory" boxes change colour with how full memory is: empty grey, Low green (under half), Busy yellow, Full red (pulsing). A label and the number of people now in memory sit next to them.
* The status is read every 3 seconds on the Data ingestion page (paused when the tab is hidden), so the boxes update on their own.
