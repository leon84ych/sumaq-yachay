# Frontend prompt: Master Catalog

Build the Master Catalog screens in the existing Angular frontend of Sumaq Yachay.
The Master Catalog is the shared list of books, one per ISBN. It is separate from
each user's personal catalog.

Follow the project's existing conventions for routing, components, state, HTTP
services, forms, styling, translations, and tests. Inspect the code before adding
anything, and reuse what exists (table, pagination, dialogs, Thema picker, book
form, toasts). Do not change the backend.

## Connection and security

- Backend: `http://localhost:8080` in development; frontend: `http://localhost:4200`.
  Use the project's existing environment setting for the base URL.
- Authentication is a session cookie. Send requests with `withCredentials: true`.
- For `POST`, `PUT`, `PATCH`, and `DELETE`, send the `XSRF-TOKEN` cookie value in
  the `X-XSRF-TOKEN` header. Reuse the existing interceptor if there is one.
- `GET /api/auth/me` returns the current user, including `id` and `role`
  (`USER`, `LIBRARIAN`, `ADMIN`). It is not wrapped in the success envelope.
- Use the role only to show or hide controls. The backend enforces permissions.
- API documentation: `http://localhost:8080/swagger-ui.html`.

## Envelopes

Success:

```json
{ "status": "success", "data": {} }
```

Error (`fields` appears only for validation errors):

```json
{ "status": 400, "code": "VALIDATION_ERROR", "message": "The request is invalid.", "fields": { "name": "must not be blank" } }
```

## Model

```ts
interface Thema {
  version: '1.7';
  mainSubject: string;          // may be ""
  additionalSubjects: string[]; // at most 20
  qualifiers: string[];         // at most 20
}

// Optional properties are omitted from responses when empty.
interface MasterBook {
  id: string;
  isbn: string;                 // ISBN-13
  name: string;
  subtitle?: string;
  author: string;
  publisher?: string;
  language: string;
  language2?: string;
  year?: number;
  firstPublishedYear?: number;
  country?: string;             // ISO 3166-1 alpha-3
  thema: Thema;
  description?: string;
  pages: number;                // 0 = unknown
  rawCategories: string[];
  workKey?: string;
  coverUrl?: string;
  userCount: number;            // users with a linked personal copy
  createdAt: string;
  updatedAt: string;
  version: number;
  contributorId?: string;
  contributorUsername?: string;
  reviewerId?: string;          // absent = unreviewed
  reviewerUsername?: string;
}

interface MasterBookPage {
  rows: MasterBook[];
  page: number;                 // 1-based
  pageSize: number;
  totalItems: number;
  totalPages: number;
}
```

## Endpoints

All paths start with `/api/v1/master-catalog`.

| Request | Who | Result |
| --- | --- | --- |
| `GET /` | Signed in | `MasterBookPage` |
| `GET /isbn/{isbn}` | Signed in | `MasterBook` |
| `POST /{id}/add-to-catalog` (no body) | Signed in | `201`, the new personal book |
| `POST /` | Librarian, Admin | `201`, `MasterBook` |
| `PATCH /{id}` | Librarian, Admin | `MasterBook` |
| `PUT /{id}/approval` (no body) | Librarian, Admin | `MasterBook` |
| `DELETE /{id}/approval` (no body) | The reviewer, or Admin | `MasterBook` |

There is no delete endpoint. Do not show a delete action.

## Search and list

Query parameters of `GET /`; all are optional and combined with AND:

- `page` (default 1, max 100000), `pageSize` (default 50, max 200)
- `search`: substring of ISBN, title, subtitle, author, or publisher
- `subject`: Thema code prefix, matching main or additional subjects
- Substring, ignoring case: `isbn`, `name`, `subtitle`, `author`, `publisher`,
  `language`, `language2`, `country`, `workKey`, `description`,
  `contributorUsername`, `reviewerUsername`
- Exact: `id`, `year`, `firstPublishedYear`, `pages`, `contributorId`, `reviewerId`
- `approved`: `true` or `false`

Results are always ordered by creation date, oldest first. Do not offer column
sorting.

Screen requirements:

- A search box for `search`, debounced, cancelling the previous request.
- A collapsible panel for the other filters, including a Thema subject picker.
- Server-side pagination with page sizes 25, 50, 100, and 200.
- Keep filters and page in the URL. Reset to page 1 when a filter changes.
- Omit empty parameters and encode values.
- Show cover (with a placeholder), title, author, publisher, year, language,
  ISBN, and user count. Open a detail view with all fields.
- Loading, empty, and error states.

## Roles and review

Regular users only receive approved books, so show them no review controls and no
`approved` filter.

Librarians and admins also get:

- An "Approved" / "Pending review" badge.
- A **Review queue** tab using `approved=false`.
- **Approve** on pending books. The detail view must show the description before
  approval, because it may come from a user's personal notes.
- **Remove approval** only if `reviewerId` equals the current user's `id`, or the
  user is an admin. Ask for confirmation: the book is hidden from regular users.
- Contributor and reviewer names. A username can be missing; show "Unknown user"
  rather than a raw ID.

## Create and edit (Librarian, Admin)

| Field | Rules |
| --- | --- |
| `isbn` | Create only, required. Valid ISBN-10 or ISBN-13; read-only when editing |
| `name` | Required, max 255 |
| `author` | Required, max 500 |
| `language` | Required, max 100 |
| `subtitle` | max 500 |
| `publisher` | max 255 |
| `language2` | max 100 |
| `year`, `firstPublishedYear` | 1–9999 |
| `country` | 3 letters |
| `thema` | Subject and qualifier codes from the Thema picker |
| `description` | max 10000, multiline |
| `pages` | 0 or more |
| `rawCategories` | max 100 entries of 255 characters |
| `workKey` | max 255 |
| `coverUrl` | `http` or `https`, max 2048 |

- A book created here is approved immediately; say so on the form.
- `PATCH` sends only changed fields. `null` clears an optional field. Send `thema`
  and `rawCategories` as complete values. Never send `isbn` or server-managed
  fields such as `id`, `userCount`, `version`, contributor, or reviewer.
- Editing keeps the approval and does not change users' personal copies.
- There is no conflict detection: reload the book before editing, and use the
  response to refresh the view.

## Add to my catalog

- Available on every visible book. On success, show a confirmation with a link to
  the new personal book.
- The copy includes the description and has no reading progress.
- Each call creates another copy. Disable the button while the request runs.

## Errors

| Status / code | Behaviour |
| --- | --- |
| `400 VALIDATION_ERROR` | Show `fields` next to the inputs |
| `401` | Use the existing sign-in flow (`GET /api/auth/google`) |
| `403` | "You are not allowed to do this"; reload the current user |
| `404 BOOK_NOT_FOUND` | The book is missing or no longer approved; refresh the list |
| `409 DUPLICATE_ISBN` | Show on the ISBN field and offer to open the existing book |

## Done when

- A regular user can search, filter, page, view, and add a book to their catalog.
- A librarian can also create, edit, review, approve, and remove their own approval.
- An admin can remove any approval.
- The screens work with a keyboard, have labelled controls, and are responsive.
- Tests cover query parameter building, role-based controls, the partial update
  body, and error handling. The project builds and its tests pass.
