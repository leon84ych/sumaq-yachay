# Task: Implement the Master Catalog and Admin Role Management UI

Implement the frontend for the latest backend Master Catalog and administrative
role-management changes. Work in the existing Angular frontend repository, not
in the backend repository.

First inspect the frontend's existing architecture, routes, authentication,
backend API client, catalog providers, forms, UI components, translations, and
tests. Follow its established conventions and reuse existing functionality.
Do not introduce a new authentication system or break existing personal catalog
and Google Drive functionality.

## Backend contract

Use the configured backend base URL. All endpoints below require the backend
session. Send credentials using the existing HTTP infrastructure. Mutating
requests require the `X-XSRF-TOKEN` header with the matching `XSRF-TOKEN` cookie,
including `PATCH`. Reuse the frontend's existing CSRF handling.

The backend returns successful feature API responses as
`{"status":"success","data":...}`. Errors have `status`, `code`, and `message`,
and may include a `fields` object. `GET /api/auth/me` is different: it returns
the user object directly, including `id` and `role`.

The current roles are:

- `USER`: browse and copy shared books.
- `LIBRARIAN`: all user actions, plus create and edit shared books.
- `ADMIN`: all librarian actions, plus manage librarian assignments.

The backend is authoritative for permissions. Use the role from
`GET /api/auth/me` for navigation and UI affordances, but handle `401` and `403`
from every request, including when a role changes in an existing session. Do
not trust locally supplied roles as authorization or add any Admin provisioning
or assignment UI.

### Master Catalog endpoints

| Method and path | Access | Behavior |
| --- | --- | --- |
| `GET /api/v1/master-catalog` | All signed-in users | Browse and search shared books |
| `GET /api/v1/master-catalog/isbn/{isbn}` | All signed-in users | Look up one shared book by ISBN |
| `POST /api/v1/master-catalog/{id}/add-to-catalog` | All signed-in users | Add a personal copy; no request body |
| `POST /api/v1/master-catalog` | Librarian or Admin | Create a shared book |
| `PATCH /api/v1/master-catalog/{id}` | Librarian or Admin | Update shared metadata |

List parameters are `page` (1-based, default 1, maximum 100000), `pageSize`
(default 50, maximum 200), optional `search`, and optional `subject`. `search`
matches ISBN, name, subtitle, author, or publisher case-insensitively;
`subject` matches a Thema subject prefix. Do not send unsupported filtering or
sorting parameters.

List response data:

```json
{
  "rows": [],
  "page": 1,
  "pageSize": 50,
  "totalItems": 0,
  "totalPages": 0
}
```

Each shared book contains `id` (UUID), normalized `isbn`, `name`, `subtitle`,
`author`, `publisher`, `language`, `language2`, `year`,
`firstPublishedYear`, `country`, `thema`, `pages`, `rawCategories`, `workKey`,
`coverUrl`, `userCount`, `createdAt`, `updatedAt`, and `version`. Optional
fields may be `null`; `userCount` can be zero. `thema` has the existing shape:

```json
{
  "version": "1.7",
  "mainSubject": "FBA",
  "additionalSubjects": ["FV"],
  "qualifiers": ["1DDU"]
}
```

`userCount` counts distinct users with at least one personal copy; it does not
count copies. Do not infer the current user's ownership from this number.

Shared books have no personal description, reading progress, dates, source, or
study state. In particular, use `pages` for total pages; never read, display,
or send a shared-book `page` field.

For `POST`, `isbn`, `name`, `author`, and `language` are required. The other
editable shared fields are `subtitle`, `publisher`, `language2`, `year`,
`firstPublishedYear`, `country`, `thema`, `pages`, `rawCategories`, `workKey`,
and `coverUrl`. Follow existing form and Thema validation patterns; the backend
validates required fields, field limits, year ranges, non-negative `pages`,
three-letter country codes, and HTTP(S) cover URLs.

The backend validates ISBN-10 and ISBN-13 checksums, removes spaces and hyphens,
and converts equivalent ISBN-10 values to ISBN-13. Show the canonical ISBN
returned by the backend. A duplicate create returns `409 DUPLICATE_ISBN`; an
invalid ISBN returns `400`, and a missing book returns `404`.

`PATCH` accepts only editable shared metadata fields, excluding ISBN and
server-managed fields. Send only fields the user changed. Explicit `null`
clears an optional field; replace a changed `thema` object as a whole. Do not
send personal fields or use a personal-catalog `PUT` to update shared metadata.
Edits must not change existing personal copies.

Adding a shared book returns `201` with the newly created **personal** book in
the response envelope, a personal-catalog `Location`, and an `ETag`. The
backend creates it without a description, progress, dates, or source. It may
create multiple copies for one user. Refresh or update the personal catalog
using its existing integration; do not make a second create request or invent a
duplicate-prevention rule.

Adding or updating a personal book with a valid ISBN automatically associates
it with the shared catalog on the backend. Missing or invalid ISBNs must remain
allowed in the personal catalog. Never send a separate master creation request
for an ordinary personal-book save.

### Admin profile endpoints

Only Admin users can call:

| Method and path | Behavior |
| --- | --- |
| `GET /api/v1/admin/profiles?page=1&pageSize=50` | Paginated account list |
| `GET /api/v1/admin/profiles/{userId}` | Account and role |
| `PUT /api/v1/admin/profiles/{userId}/librarian` | Assign Librarian |
| `DELETE /api/v1/admin/profiles/{userId}/librarian` | Revoke Librarian |

The page has the same pagination shape and limits as the Master Catalog. Each
record contains `id`, `email`, `displayName` (which may be `null`), and
`role`. Grant and revoke return the updated record and are idempotent.
Revocation changes `LIBRARIAN` to `USER`. The backend forbids changing the
current Admin's own role or another Admin's role. There is no endpoint for
granting Admin or editing private user data.

## Required frontend behavior

### Master Catalog

1. Add an authenticated Master Catalog feature and navigation using the
   frontend's existing feature organization and routing.
2. Provide browsing, search, Thema subject filtering, pagination, and ISBN
   lookup. Display relevant metadata, total pages, and the distinct-user count.
3. Allow a signed-in user to add a selected shared book to their personal
   catalog. Show the operation's progress, result, and errors; avoid accidental
   double submissions and preserve existing provider behavior.
4. Provide create and edit controls only to Librarians and Admins. Use the
   shared fields and contract above, including partial updates and field errors.
5. Handle empty results, missing books, invalid ISBNs, duplicate ISBNs, expired
   sessions, forbidden requests, and network failures without reporting success.

### Admin profiles

1. Add an Admin-only route and navigation entry using the existing guard and
   authorization patterns.
2. List accounts and roles with pagination; support viewing an account's role.
3. Let Admins grant or revoke Librarian status for eligible accounts, with a
   clear confirmation or existing equivalent for role changes. Disable or omit
   these actions for the current Admin and other Admin accounts.
4. Update displayed roles from the server response; handle missing accounts,
   access revocation, expired sessions, and errors explicitly.

### Integration and accessibility

- Preserve all existing personal catalog flows, provider selection, login,
  privacy behavior, and Drive functionality. The Master Catalog depends on the
  backend session; handle an unconfigured backend according to existing UX.
- Follow existing responsive design, accessibility, localization, and loading
  state conventions. Use accessible labels and keyboard-operable controls.
- Reuse existing typed API models, interceptors, error handling, components,
  and tests where appropriate. Avoid unnecessary dependencies or unrelated
  refactoring. Do not modify the backend.
- Do not assume the backend provides sorting, user search, individual master
  lookup by UUID, shared descriptions, or role-assignment endpoints beyond
  those specified above.

## Tests and verification

Add focused tests following the frontend's existing test tooling for:

- Catalog list/search, pagination, ISBN lookup, empty/not-found/error states,
  displayed metadata, and distinct-user count.
- Copying a shared book once per user action, using the returned personal book,
  and not sending personal fields or a second create request.
- Librarian/Admin creation and partial editing; regular users cannot access
  privileged controls. Cover invalid input, duplicate ISBN, and `403` responses.
- Admin-only navigation, account pagination, grant and revoke, protected Admin
  accounts, and server-side authorization failures after role changes.
- Session credentials and CSRF integration using existing test patterns, plus
  regression coverage for the existing personal catalog and provider behavior.

Run the relevant existing tests, new tests, lint, type-check, and build commands
available in the frontend repository. Report what passed or failed, any
limitations, and changed files. Do not claim validation that was not run.