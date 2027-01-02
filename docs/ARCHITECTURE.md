# Architecture Overview — sumaq-yachay

## Backend shared catalog and roles

When `backendApiUrl` is configured, authenticated users can browse the shared
catalog at `/master-catalog`. Shared-book copies are created by the backend and
the returned personal book is added to the existing local catalog cache. Shared
metadata editing and approval review are available to backend Librarians and
Admins. Catalog filters and page are kept in the URL. The
`/admin/profiles` route is restricted to Admins and manages user accounts
(search, view, update and deactivate). Permissions are verified by the backend
on every request.
The personal catalog backend adapter maps the Swagger `items`/`currentPage`
response to the local pagination model and sends structured Thema data on writes.
Direct Google Drive and local sample data do not provide these backend features.

Backend domain entries are fetched in pages of 50 into IndexedDB; all domain
searches use the local cache. Empty backend domains have no container: selecting
a new domain opens its first-entry form, and whole-domain deletion is unavailable.
Content writes use `contentVersion`, while Learn changes use a separate durable
feed-state queue and `feedVersion`. Conflicts are retained locally and
reported rather than automatically overwriting the server; conflict resolution
is not yet available in the UI. A backend refresh merges cached entries and
does not infer deletions from the absence of an entry in a paginated response.

`sumaq-yachay` is a lightweight, client-heavy web application designed for personal knowledge management and learning. It leverages **Google Sheets** as a cloud-hosted content management system, supports either direct **Google Drive/Sheets API** access or a **Google Drive API** proxy, uses **Angular** for reactive user interfaces, and **IndexedDB** (via **Dexie.js**) for an offline-first local data layer.

Backend selection is deployment configuration in `src/environments/environment.ts`:

- `googleClientId: ''` selects direct Google Drive/Sheets access.
- A valid Google Drive `/exec` URL selects the Drive adapter.

Users do not choose a provider in Settings. The configured `googleClientId` is used for the
appropriate GIS identity-token or OAuth flow.

---

## High-Level System Architecture

```
 +-------------------------------------------------------------------+
 |                        GOOGLE ECOSYSTEM                           |
 |                                                                   |
 |  +--------------------+         +------------------------------+  |
 |  | Master Index Sheet |         | Data Sheets                  |  |
 |  | (Catalog / Config) |         | (Words, Concepts, Relations) |  |
 |  +---------+----------+         +--------------+---------------+  |
 |            |                                   |                  |
 |            +-----------------+-----------------+                  |
 |                              |                                    |
 |                              v                                    |
 |               +------------------------------+                    |
 |               |  Google Drive API Web App  |                    |
 |               |  (Drive Execution Engine)      |                    |
 |               +--------------+---------------+                    |
 +------------------------------|------------------------------------+
                                | JSON over HTTP GET
                                v
 +-------------------------------------------------------------------+
 |                         ANGULAR CLIENT                            |
 |                                                                   |
 |               +------------------------------+                    |
 |               |  Data Sync Service           |                    |
 |               |  (HTTP Client / Normalizer)  |                    |
 |               +--------------+---------------+                    |
 |                              |                                    |
 |               +--------------v---------------+                    |
 |               |    IndexedDB (Dexie.js)      |                    |
 |               |    (Local Cache & Search)    |                    |
 |               +--------------+---------------+                    |
 |                              |                                    |
 |               +--------------v---------------+                    |
 |               |   Reactive UI Components     |                    |
 |               |   (Words, Concepts, Graphs)  |                    |
 |               +------------------------------+                    |
 +-------------------------------------------------------------------+
```

---

## Architectural Layers & Responsibilities

### 1. Data Source Layer (Google Sheets)
* **Master Index Sheet (Catalog):** Serves as the central directory of study entries (`subject`, `topic`, `name`, `author`, `description`, `source`, `active`). A reserved first row holds the linked **Domain Data Spreadsheet ID** — this value is configured manually inside Google Sheets only. It is never surfaced in the Catalog UI and cannot be created, edited, or deleted through the app, for security reasons (see *Security & Privacy Considerations*).
* **Domain Data Sheets:** Individual named tabs (e.g. `Words`, `Concepts`, `Relations`) inside the linked Domain Data Spreadsheet. A sheet is no longer classified by an explicit `Type` column — the **tab/sheet name itself** determines which schema and component renders its rows.
  * **Words & Definitions:** Key-value style tables with word terms, phonetic guides, and definitions.
  * **Concepts & Multiple Definitions:** One-to-many structures linking a single concept to multiple explanatory records.
  * **Concept Relations:** Edge-list tables defining relational structures between nodes/concepts for dynamic rendering.

### 2. Integration / API Layer
The application injects provider-neutral book and domain ports. The selected adapter is:

* **Google Drive adapter:** Uses OAuth access tokens and calls the Drive/Sheets APIs directly,
  provisioning the app's tagged catalog and book files on demand.
* **Google Drive API adapter:** Calls the configured Web App and uses GIS ID tokens.

For the Drive configuration:
* **Serverless Execution:** Runs directly inside the user's Google account context.
* **Identity-Verified Requests:** Every `GET`/`POST` call carries the caller's Google ID token (issued client-side by Google Identity Services). Google Drive verifies the token before touching `SpreadsheetApp`; requests with a missing/invalid token are rejected.
* **Auto-Provisioning:** Resolves the Master Index Spreadsheet **for the verified identity**, creating it automatically on first use. When a user creates their first Catalog item, the linked Domain Data Spreadsheet is likewise created on demand if it doesn't already exist — no manual template copying required.
* **Unified Payload Generation:**
  * Parses the Master Index Sheet.
  * Extracts records from all active linked Google Sheets via `SpreadsheetApp`.
  * Transforms raw tabular rows into clean, strongly typed JSON payloads.
* **CORS & HTTP Endpoint Handling:** Serves payload responses over `HTTP GET` via `ContentService.createTextOutput()` with `MimeType.JSON`.

### 3. Storage & Cache Layer (IndexedDB via Dexie.js)
* **Offline-First Storage:** Local persistence in browser storage using `Dexie.js` as an ORM-like wrapper over `IndexedDB`.
* **Zero-Latency Reads:** All UI components fetch data directly from local storage using reactive queries (`liveQuery`), eliminating UI blocking during network requests.
* **Background Synchronization:** Synchronizes with Google Drive API asynchronously; local stores are updated in atomic transactions upon successful network response.
* **Domain Entry IDs:** New client-created entries use `bookId_DOMAIN_timestamp`, with the configured domain name and a millisecond timestamp. IDs are monotonic within one application instance, but timestamps alone cannot guarantee uniqueness across tabs or devices. Existing IDs are unchanged. The Google Drive create response remains authoritative, so the backend must retain the supplied ID to preserve this format after synchronization.

### 4. Presentation Layer (Angular Frontend)
* **Reactive Core:** Built with Angular signals, reactive components, and standalone design patterns.
* **Authentication:** `LoginComponent` + `GoogleAuthService` render the Google Sign-In button (Google Identity Services), cache the resulting ID token, and expose the signed-in user's profile. Sync/write actions are blocked client-side until the user is signed in.
* **Dynamic Component Dispatcher:** Resolves visual layouts dynamically based on the **Domain Data Sheet's name** (e.g. a `Concepts` tab renders `ConceptsViewComponent`, a `Relations` tab renders `RelationsGraphComponent`), rather than an explicit type field.
* **Settings & Onboarding:** Manages sample-data mode, theme/text-size, language, local-data cleanup,
  and manual sync controls. Backend provider and URL are deployment configuration.

---

## Data Flow & Synchronization Strategy

1. **App Initialization:** The Angular client boots up and queries IndexedDB directly. Rendered components display the most recent cached dataset instantly.
2. **Sign-In Gate:** The user signs in with Google (GIS). The resulting ID token is required before any sync/write action proceeds; unauthenticated attempts are blocked client-side (`CATALOG.ERRORS.authRequired`).
3. **Sync Trigger:** An automated background request or manual action calls the configured adapter.
   Drive sends an ID-token authenticated request; Drive uses the OAuth access token.
4. **Payload Ingestion:** The client receives normalized JSON objects from Google Drive API. On first use, Google Drive may have just auto-created the Master Index/Domain Data files for this identity before responding.
5. **Atomic Update:** A Dexie read-write transaction overwrites or merges local IndexedDB records.
6. **Reactive UI Refresh:** Observable/Signal streams notify visual components of store changes, triggering instant UI updates without manual reloads.

### Domain refresh and local study state

The shared local repository merge preserves study fields for concepts, quotes, characters, places,
book events, relations, associations, glossary, notes, and questions. Passages use their own merge
but call the same preservation helper. For a matching `[bookId, id]`, the helper copies
`lastSeen` and `lastReview` when they are `Date` objects; `interval`, `forgotten`, and `recalled`
when they are finite numbers; and `affinity`, `easeFactor`, `complexity`, `repetitions`, and
`history` when present. The Drive mappers do not serialize these local study fields.

Most Learn domain records extend `Feed`; notes extend `Domain` but Learn can store local study
fields on them. Questions extend `Learnable`, use the same preservation helper, and are not Learn
feed entries. INDEX extends `Domain`, is not a Learn feed domain, and has its own refresh logic
that does not call the study-state preservation helper.

Normal refresh retains pending/error records and records changed during the fetch rather than
replacing them; records deleted locally during the fetch are not reintroduced. The per-book
**Download everything from the server** operation intentionally releases unsynchronized records,
refreshes them, and removes records absent from the returned set. It retains Feed state for matching
records; removed records lose their state. Clearing IndexedDB, including through the catalog-wide
**Download from server** action, also removes local study state.

---

## Usage Quotas, Rate Limits & Platform Constraints

Because this architecture relies on free-tier consumer Google accounts (`@gmail.com`), execution constraints must be respected:

| Constraint / Metric | Limit / Threshold | Architectural Mitigation |
| :--- | :--- | :--- |
| **Drive Execution Timeout** | 6 minutes per execution | Single fetch operation per sheet; pre-compiled response payloads. |
| **Google Drive API Fetch Quota** | ~20,000 calls / day | Offline-first architecture limits fetches to app boot or manual user sync. |
| **CORS / HTTP Redirects** | `302 Redirect` on Drive endpoints | Use standard `GET` requests; rely on native browser redirect following. |
| **LocalStorage Storage Limit** | ~5 MB maximum | Abandoned in favor of IndexedDB (>250 MB browser allocation). |
| **Read Latency (Drive Fetch)** | 1.5s – 4.0s average response | Decoupled UI rendering from API response via IndexedDB caching. |

---

## Security & Privacy Considerations

* **Data Ownership:** Content remains entirely within the user's personal Google Drive and local browser storage.
* **Zero Central Backend:** No intermediary backend server stores, tracks, or routes user data.
* **Identity-Verified Endpoint:** Every request must carry a valid Google ID token (from Google Identity Services sign-in); Google Drive verifies it before any Sheets access. This replaces the earlier "secret URL" trust model with per-request identity verification.
* **SheetID Isolation:** The Domain Data Spreadsheet ID is resolved internally by Google Drive (from its own reserved config row) and is never sent to, stored by, or accepted from the Angular client. This prevents an attacker from guessing or substituting another user's Sheet ID to read foreign data.
* **Auto-Provisioning Scope:** Files are only ever created for, and scoped to, the verified identity making the request — auto-provisioning never creates or touches another user's Master Index or Domain Data files.

---

## Technology Stack

* **Frontend Framework:** Angular (Latest Stable Version)
* **Local Persistence:** IndexedDB + Dexie.js
* **Backend Platform:** Google Drive API (JavaScript ES6+)
* **Data Provider:** Google Sheets
* **Build & Deployment:** Node.js, npm, GitHub Pages / Vercel
