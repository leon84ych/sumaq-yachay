# Prompt: Connect the Angular catalog to the Spring Boot backend

You are working in the Sumaq Yachay Angular application (Angular 22, standalone components,
signals, Transloco, Vitest specs). The Spring Boot backend now has a catalog API, and your task
is to make the application use it for the book catalog whenever a backend URL is configured,
while keeping Google Drive as the provider when it is not.

The backend half is finished and tested; do not change it. The frontend already signs in
through the backend (`BeAuthApiService` in `src/app/core/infrastructure/be-api/`) and selects
that mode with `environment.backendApiUrl`. The catalog still always goes to Google Drive:
`app.config.ts` binds `BOOK_API` to `GoogleDriveBookApiService` unconditionally.

Read `AGENTS.md` and `.github/copilot-instructions.md` first and follow their conventions.

## What done looks like

With `environment.backendApiUrl` set (the development build):

1. A signed-in user can add a book, edit it, toggle "studying", and delete it, and each change
   reaches the backend.
2. The two catalog sync actions load the user's books from the backend.
3. Reloading the page and syncing again shows the same books, including edits made before the
   reload.
4. Nothing calls Google Drive or Sheets for catalog operations.

With `environment.backendApiUrl` empty (GitHub Pages), the application behaves exactly as it
does today, and no request goes to the backend.

## The backend as it is now

Everything in this section was verified against the running backend. The full reference is
`docs/catalog-api.md` in the backend repository (`sumaq-yachay-be`, normally a sibling
folder); read it if you need a detail that is not here.

### Access

- Every endpoint needs the backend session cookie, so requests must use
  `withCredentials: true`.
- `POST`, `PUT` and `DELETE` need the header `X-XSRF-TOKEN` with the current value of the
  `XSRF-TOKEN` cookie. Read the cookie when sending; its value changes at login and logout.
- CORS allows only the request headers `Accept`, `Content-Type`, `If-Match` and
  `X-XSRF-TOKEN`. Any other custom header makes the browser's preflight fail. The response
  headers `ETag` and `Location` are readable.
- The owner of a book is always the signed-in account. There is no user ID to send.

### Endpoints

| Request | Success | Purpose |
| --- | --- | --- |
| `GET /api/v1/catalog?page=1&pageSize=50` | `200` | One page of the user's books, ordered by `row` |
| `GET /api/v1/catalog/{id}` | `200` | One book |
| `POST /api/v1/catalog` | `201` | Create a book |
| `PUT /api/v1/catalog/{id}` | `200` | Replace a book's content |
| `DELETE /api/v1/catalog/{id}` | `204` | Delete a book |

`{id}` is the backend's own ID (a UUID), not the catalog ID the user types. `page` starts at
1 and `pageSize` can be 1 to 200. The list also accepts `search`, `subject` and
`studyingOnly`, which this task does not need because the application filters locally.

Responses with a body are wrapped: `{ "status": "success", "data": ... }`. For the list,
`data` is `{ rows, page, pageSize, totalItems, totalPages }`. For one book, `data` is the book
and the `ETag` header carries its version, for example `"3"`.

### A book

```json
{
  "id": "90903276-abb0-4490-83ab-cba9a6cf0d57",
  "externalId": "dune-1965",
  "row": 1,
  "isbn": "9780441172719",
  "name": "Dune",
  "subtitle": null,
  "author": "Frank Herbert",
  "publisher": null,
  "language": "English",
  "language2": null,
  "year": 1965,
  "firstPublishedYear": null,
  "country": "USA",
  "thema": { "version": "1.7", "mainSubject": "FL", "additionalSubjects": [], "qualifiers": [] },
  "description": null,
  "page": 0,
  "pages": 412,
  "startDate": null,
  "endDate": null,
  "source": null,
  "rawCategories": [],
  "workKey": null,
  "coverUrl": null,
  "studying": true,
  "count": 0,
  "createdAt": "2026-12-24T04:33:19.720226Z",
  "updatedAt": "2026-12-24T04:33:19.720226Z",
  "version": 0
}
```

How this differs from the frontend's `BookRaw`:

- **Two identifiers.** In a response, `id` is the backend UUID and `externalId` is the
  frontend's catalog ID (`BookRaw.id`). In a request, the backend reads the catalog ID from
  `externalId`, or from `id` when `externalId` is absent, so sending the frontend's `id` works.
  The catalog ID is unique per account, ignoring case, and cannot be changed afterwards.
- **`thema` is an object.** The compact JSON string that `BookDriveMapper.toRaw` produces
  (`{"v":"1.7","m":"FL"}`) is rejected with `400`. `normalizeThema` already converts it.
- **Absent values are `null`.** The Drive adapter returns empty strings instead.
- **`row`** is assigned by the backend at creation and never changes or gets reused, so rows
  are not consecutive after a delete.
- **`count`** is stored as sent. The backend holds no domain entries and cannot compute it.
- **`updatedAt`, `createdAt` and `version`** are set by the backend; values sent for them are
  ignored, like any property the backend does not know.

Rules the backend enforces, which older local records might break: `name`, `author` and
`language` are required; `country` must be three letters; `coverUrl` must start with `http://`
or `https://`; dates must be `YYYY-MM-DD`; years must be 1 to 9999; `page` must not exceed
`pages` when `pages` is above 0; `endDate` must not be before `startDate`. Blank text is
treated as absent, so empty strings are fine.

`PUT` replaces the whole book: an optional field left out of the body is cleared. Always send
the complete record. Only `count` is kept when omitted.

### Versions

Every change increases `version`. Send the version you last saw in `If-Match` (for example
`If-Match: "3"`) when updating. If the book has changed since then, the backend answers `409`
and changes nothing. Without `If-Match` the update overwrites whatever is stored.

### Errors

Every error has this body; `fields` appears only when specific fields are at fault.

```json
{ "status": 400, "code": "VALIDATION_ERROR", "message": "The request is invalid.", "fields": { "name": "must not be blank" } }
```

| Status | `code` | Meaning |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR`, `MALFORMED_REQUEST` | A field or parameter is invalid, or the body is not JSON |
| `401` | `UNAUTHENTICATED` | No backend session (it expires after 30 minutes without requests) |
| `403` | `FORBIDDEN` | CSRF token missing or wrong |
| `404` | `BOOK_NOT_FOUND` | No such book in this account |
| `409` | `VERSION_CONFLICT` | The book changed since the version in `If-Match` |
| `409` | `DUPLICATE_ID` | The account already has a book with this catalog ID |
| `422` | `INVALID_BOOK` | Fields conflict with each other, or the catalog ID was changed |

### What the backend does not have

- **No lookup by catalog ID or by row.** A book can only be addressed by its backend UUID.
- **No domain sheets.** Domain entries, quiz history and their synchronization stay in Google
  Drive and are outside this task.
- **No health endpoint reachable from the browser.** Any successful `/api` call shows it is up.

## The frontend as it is now

- `BookApiPort` in `src/app/core/infrastructure/persistence-api.port.ts` is the contract.
  It addresses books by catalog ID and row: `saveBook(id, row, rowData)` both creates and
  updates, and `deleteBookItem(row, id)` and `getBookInfo(row)` take no backend ID.
- `BookDriveRepository` wraps the port and passes each raw row through `BookDriveMapper`.
  It rejects a response whose `role` is not `admin`, `user` or `guest`, and a `getBookInfo`
  response without an `id` and a `sheets` array.
- `BookService.saveItem` keeps only `id`, `row` and `updatedAt` from the save response, and
  the book form builds each record from its own fields. Extra properties on a record are
  therefore lost on every edit.
- `BeAuthApiService` reads the CSRF cookie and sets `withCredentials` itself, privately.
- `errorInterceptor` (`src/app/error/error.intereptor.ts`) shows a global message for every
  failed request and rethrows a plain `Error`, which loses the HTTP status and the body.
- In backend mode `GoogleAuthService.idToken()` is always `null`, `isSignedIn()` reflects the
  backend session, and the permission role is set from the backend's `role`, which is `USER`
  for every account.

## What to build

### Provider selection

Bind `BOOK_API` through a factory that returns the new adapter when `environment.backendApiUrl`
is non-empty and `GoogleDriveBookApiService` when it is empty. The choice is made once, when
the application is configured, from the same value that `BeAuthApiService` uses, so login mode
and catalog provider can never disagree. `DOMAIN_API` stays bound to Google Drive.

### The adapter

Add `SpringBookApiService` under `src/app/core/infrastructure/be-api/`, implementing
`BookApiPort`. Repositories, `BookService` consumers and components should not need to know
which provider is active.

| Port method | What it does against the backend |
| --- | --- |
| `getBooks(page, pageSize)` | `GET /api/v1/catalog`. Map `totalItems` to `totalRows`, and use the same `sheetName` the Drive adapter returns. |
| `saveBook(id, row, rowData)` | `POST` when the backend has no book with this catalog ID, otherwise `PUT` to its backend ID with `If-Match`. Return the saved book. |
| `deleteBookItem(row, id)` | `DELETE` by backend ID. If the backend has no such book, report success: there is nothing left to delete, and the local record must be removable. |
| `getBookItem(row, id)` | `GET` by backend ID. |
| `getBookInfo(row)` | The book for that row, with `sheets: []`. |
| `getSheetNames(row)` | `sheets: []`. |
| `getHealth()` | A cheap authenticated call such as the first catalog page with `pageSize=1`. |

Shape the results like the Drive adapter's, so the code downstream sees the same thing in
both modes: `status: 'success'`, a valid `role`, the catalog ID in `id`, empty strings where
the backend sends `null`, `thema` as the structured object, and `syncStatus: 'synced'`.
`GoogleDriveBookApiService.valuesToBookRecord` shows the shape to match. Build the request
body explicitly from the record rather than passing it through, converting `thema` on the
way.

### Finding a book's backend ID and version

Because the port speaks in catalog IDs and rows, and local records cannot be relied on to
carry backend values, the adapter has to hold that mapping itself. The recommended design is
an in-memory index inside the adapter, keyed by lower-cased catalog ID, holding each book's
backend ID, version and row:

- Fill it from every response that returns books (list, create, update).
- Before the first write or lookup in a page load, load it completely by reading the catalog
  pages once. With `pageSize=200` this is usually one request.
- Use it to decide between `POST` and `PUT`, to build URLs, to send `If-Match`, and to answer
  `getBookInfo(row)`.
- Drop an entry when its book is deleted, and empty it when the session ends.

Take `If-Match` only from this index. It is refreshed by every response, so it is current,
whereas a version copied onto a local record goes stale after the next edit and would cause
false conflicts.

If you find a simpler design that meets "What done looks like", including after a reload,
use it and say why.

### Requests to the backend

All backend calls need credentials, and writes need the CSRF header. `BeAuthApiService`
already does this privately; share that logic rather than copying it, for example with an
interceptor that applies only to URLs under `environment.backendApiUrl`. Requests for
translations, documentation and Google APIs must stay untouched. If the `XSRF-TOKEN` cookie
does not exist yet, a `GET /api/auth/me` creates it.

## Where the current code blocks backend mode

A correct adapter is not enough. These four places stop the catalog from working against the
backend, and each needs a change.

**Sync and delete are gated on the Drive token.** `BookService.syncFromRemote`,
`mergeFromRemote` and `deleteBookRecord` return early with `BOOK.ERRORS.authRequired` when
`authService.idToken()` is empty, and the two sync buttons in `book.html` are disabled on the
same condition. In backend mode that token never exists. Gate these on being signed in
instead; `authService.isSignedIn()` already answers correctly for both modes.

**The role hides every write action.** `PermissionService` allows `CREATE_BOOK`,
`UPDATE_BOOK` and `DELETE_BOOK` only for `admin`, and backend accounts are `user`, so the add,
edit and delete controls never render. See the decision below.

**The error interceptor hides what went wrong.** The adapter must see the HTTP status and the
error `code` to tell a version conflict from a missing book from an expired session. Give
backend calls a way to receive the original `HttpErrorResponse`, for example an
`HttpContextToken`, without weakening the handling of other requests. The interceptor's
existing exception for `/api/auth/me` is the same idea.

**Entry counts would be reset after every sync.** After both sync actions,
`BookEntryCountService.recalculateBooks` calls `getBookInfo` for each book, adds up the
counts of its domain sheets, and saves the book whenever the total differs from its `count`.
The backend has no domain sheets, so the total would be 0: every book's count would be
overwritten with 0 and each sync would send one update per book. Recalculation must be
skipped when the provider cannot report domain sheets. Express that as a capability of the
provider on the port, not as a check for which provider is active.

## Decisions already made

Please implement these as stated; if one turns out to be unworkable, stop and report why.

- **`user` may manage books.** Add `user` to the roles allowed for `CREATE_BOOK`,
  `UPDATE_BOOK` and `DELETE_BOOK`. Each account owns its catalog, and the backend enforces
  that. Leave the domain operations (`CREATE_ROW`, `DELETE_ROW`, `CREATE_DOMAIN`,
  `DELETE_DOMAIN`) for `admin` only: the backend does not support domain entries, so hiding
  those controls in backend mode is the intended result. The role `user` occurs only in
  backend mode, so Drive mode is unaffected. Update `permission.service.spec.ts` to match.
- **A version conflict is shown, not resolved.** On `409 VERSION_CONFLICT`, fail the save with
  a translated message asking the user to sync. Do not retry without `If-Match` and do not
  merge.
- **An expired session signs the user out.** On `401` from a catalog call, the user ends up
  in the signed-out state with the sign-in button, as after a failed session restore. No
  retry loop.
- **Nothing is uploaded automatically.** Books cached in IndexedDB from Drive mode are not
  sent to the backend on startup or on sync. A book reaches the backend only when the user
  saves it.
- **Book detail without domains.** In backend mode a book's detail page shows the book and no
  domain sheets. It must open without errors; making domain entries work is a later task.
- **The existing sync semantics stay.** The download action still clears local data first and
  the merge action still skips locally changed books. Do not add new sync logic to components.

## Out of scope

- Any change to the backend.
- Domain entries, quiz history, and anything else behind `DOMAIN_API`.
- Using the backend's `search`, `subject` or `studyingOnly` filters; filtering stays local.
- Removing or rewriting the Google Drive adapters.
- Provider checks inside catalog components or services. The only places that know about the
  backend are the provider factory, the `be-api` folder, and the HTTP plumbing.

## Tests

Follow the existing specs (`be-auth-api.service.spec.ts` uses `HttpTestingController` with
the jsdom environment). Cover at least:

- The factory returns the Drive adapter for an empty URL and the Spring adapter for a set one.
- `getBooks` sends credentials to the configured URL and maps paging and every `BookRecord`
  field, including `null` values and the two identifiers.
- `saveBook` sends `POST` for a new catalog ID, and `PUT` with `If-Match` and the CSRF header
  for a known one; the body carries `thema` as an object.
- A second save of the same book uses the version returned by the first.
- After a simulated reload (a fresh adapter), saving an existing book results in `PUT`, not a
  duplicate `POST`.
- `deleteBookItem` sends `DELETE` with the CSRF header and succeeds when the book is unknown.
- `409 VERSION_CONFLICT` and `401` produce the behaviour decided above.
- Entry counts are not recalculated, and no update is sent, after a sync in backend mode.
- `user` can create, update and delete books but not domain rows.

The development environment has the backend URL set and specs run against it, so check that
existing specs do not start sending real requests to `localhost:8080`. Then run `npm test`
and `npm run build`; both must pass, including the specs that already exist.

## Verifying in the browser

The backend must be running a build that includes the catalog. Check with
`GET http://localhost:8080/api/v1/catalog`: a `401` whose body contains `"UNAUTHENTICATED"`
means it is. A `401` with an empty body is an older build that needs a restart. If the backend
is not available, do not try to start or change it; say so in your report.

With it running and `npm start`:

1. Open `http://localhost:4200`, sign in, and type `ada` on the mock sign-in page.
2. Add a book. Confirm it appears, and that the network tab shows a `POST` to
   `/api/v1/catalog` answering `201`.
3. Edit the book and toggle "studying". Confirm each sends a `PUT` answering `200`, with an
   `If-Match` header.
4. Reload the page, run the download sync, and confirm the book is there with the edits.
5. Edit it once more after the reload and confirm a `PUT`, not a second `POST`.
6. Delete it and confirm a `DELETE` answering `204`, and that a sync does not bring it back.
7. Confirm no request went to `googleapis.com` during these steps.

## What to report back

Finish with a short summary: the files you added or changed, the result of `npm test` and
`npm run build`, and which of the seven browser steps you actually performed. State plainly
anything you could not verify, any decision above you could not implement as written, and
anything in this brief that did not match what you found in the code.
