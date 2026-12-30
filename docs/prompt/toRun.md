# Implement admin account and profile management

Implement an admin-only frontend for the existing Sumaq Yachay backend. Inspect the
frontend first and reuse its Angular architecture, routing, authentication, API
client, components, styles, localization, and tests. Do not change unrelated features.
Use the configured backend base URL rather than hardcoding localhost.

## Authentication and access

- Allow only signed-in users whose current role is `ADMIN` to access the admin UI.
  Use the existing auth/session state or refresh it through `GET /api/auth/me`,
  whose response is a **plain object** containing `id` and `role`.
- Admin endpoints remain the authority: handle `401` by following the existing
  sign-in/session-expiry flow, and `403` by showing an access-denied message.
- Use the existing cookie-based session with credentials for cross-origin requests.
  For `POST`, `PUT`, and `DELETE`, use the existing CSRF integration: send the
  `XSRF-TOKEN` cookie value in the `X-XSRF-TOKEN` header. Do not use bearer tokens,
  send an actor ID, or bypass CSRF.
- Admins can read private profile details. Do not expose that data outside the admin
  UI or store it unnecessarily in persistent browser storage.

## Backend contract

All paths below are relative to the backend base URL. Except for `204` responses,
successful admin responses use:

```json
{ "status": "success", "data": {} }
```

Errors are not wrapped in `data`; they use `{ "status": 400, "code": "...",
"message": "...", "fields": { "field": "message" } }`, with `fields` present only
when applicable. Use the actual HTTP status and `code`; display field errors when
available. A `204` has no response body.

### Accounts and librarian roles

| Method and path | Behavior |
| --- | --- |
| `GET /api/v1/admin/profiles?page=1&pageSize=50` | List accounts, including accounts that have no profile. |
| `GET /api/v1/admin/profiles/{userId}` | Read an account and its role. |
| `PUT /api/v1/admin/profiles/{userId}/librarian` | Assign `LIBRARIAN`. |
| `DELETE /api/v1/admin/profiles/{userId}/librarian` | Revoke `LIBRARIAN`, making the account a `USER`. |

An account item is `{ "id": "uuid", "email": "string", "displayName": "string or
null", "role": "USER | LIBRARIAN | ADMIN" }`. Role updates return the updated account
in the success envelope and are idempotent. An Admin cannot change their own role or
another Admin's role. Hide or disable inapplicable actions, but still handle backend
rejections. Do not offer an unsupported promotion to Admin.

The account list has only `page` and `pageSize` controls; it is ordered by creation
time and ID. It does not expose a server-side filter, role sort, profile-exists flag,
or deactivation status. Do not infer these from a page of results. Fetch the profile
when the admin opens an account; if it is missing, offer profile creation.

### Profiles

In all paths, `{userId}` means the **account UUID**, not the profile's own `id`.
Encode username path segments and query parameters.

| Method and path | Behavior |
| --- | --- |
| `GET /api/v1/admin/profiles/search` | Search existing profiles by associated account details; see search below. |
| `GET /api/v1/admin/profiles/by-username/{username}` | Get a profile by exact, case-insensitive username. |
| `GET /api/v1/admin/profiles/{userId}/profile` | Get a profile by account UUID. |
| `POST /api/v1/admin/profiles/{userId}/profile` | Create a profile for an existing account; returns `201`, a `Location` header, and the profile. |
| `PUT /api/v1/admin/profiles/{userId}/profile` | Update an existing profile; returns `200` and the profile. |
| `DELETE /api/v1/admin/profiles/{userId}` | Deactivate the account; returns `204` without a body. |

The backend does **not** create accounts through this API. Profile creation targets an
existing account, returns `404` for a missing account, and `409` (`PROFILE_EXISTS`)
when a profile already exists. Profile lookup and update return `404` (`NOT_FOUND`)
when no profile exists. Account lookup and role operations return `404`
(`USER_NOT_FOUND`) for a missing account. Offer create after confirming that the
profile lookup returned `404`, not after other errors.

Deactivation is not profile deletion: the account, profile, and books are retained;
existing sessions are rejected on the next request and future sign-ins fail. Admin
accounts cannot be deactivated, and there is no reactivation endpoint. Label the
action **Deactivate account**, explain the effects, and require confirmation. Do not
offer a standalone profile delete or reactivation action. A deactivated account can
still appear in the account list/search, which does not return a `deleted` flag;
refresh results but do not claim the account was removed or infer its status.

### Search and pagination

Provide separate account-list and profile-search views or clearly separated modes.
Profile search excludes accounts without profiles, including before pagination and
counting. It filters **account** fields, not profile fields:

| Query parameter | Behavior |
| --- | --- |
| `id` | Exact account UUID. |
| `role` | Exact `USER`, `LIBRARIAN`, or `ADMIN`. |
| `provider`, `providerSubject`, `email`, `displayName` | Trimmed, case-insensitive substring; `%`, `_`, and backslash are literal characters. |
| `sortBy` | `id`, `provider`, `providerSubject`, `email`, `displayName`, `role`, `createdAt`, `updatedAt`, or `lastLoginAt`; default `createdAt`. |
| `direction` | `ASC` (default) or `DESC`. |
| `page`, `pageSize` | 1-based page `1..100000` and size `1..200`; defaults `1` and `50`. |

Filters combine with AND. Offer all supported filters, a clear/reset action, sort
field and direction controls, and an exact username lookup. Do not present username,
profession, birth date, visibility, or social accounts as supported search filters.
Reset to page 1 when filters, sort, or page size change; retain filters and sorting
when navigating pages. Use server-side results, totals, and ordering rather than
filtering or sorting a single page in the browser.

Both account list and profile search return:

```json
{
  "status": "success",
  "data": {
    "items": [],
    "currentPage": 1,
    "totalItems": 0,
    "totalPages": 0
  }
}
```

The item type differs: account-list items are accounts; profile-search items are
profiles. Do not expect `rows`, `page`, or `pageSize` in these responses. Profile
search results do not contain account email, display name, provider, or role. If
the UI needs those fields, retrieve the account by the profile's `userId`, with
appropriate loading/error handling; do not confuse the profile ID with the account
ID. Show current page, total pages, total items, page-size selection, and disabled
previous/next controls at boundaries. Handle empty and out-of-range pages.

## Profile model and editor

Admin profile responses can contain `id`, `userId`, `username`, `profilePictureUrl`,
`bio`, `socialAccounts`, `countryCode`, `city`, `profession`, `birthDate`, `showAge`,
`age`, `visibility`, `createdAt`, and `updatedAt`. Null-valued fields may be omitted.
`socialAccounts` contains configured usernames under `instagram`, `facebook`, `x`,
and `threads`; it is not `socialLinks` and contains no full URLs. Build any social
URLs in the frontend. `birthDate` and `showAge` are available to admins even for
private profiles; `age` is present only when enabled and calculable.

Build accessible create and edit forms for `username`, `bio`, the four social
usernames, `countryCode`, `city`, `profession`, `birthDate`, `showAge`, and
`visibility` (`PUBLIC`, `PRIVATE`, `READING_CLUBS_ONLY`). A profile may be created
without a username; its default visibility is `PRIVATE` and `showAge` defaults to
`false`. When a username is supplied, use 3-30 letters, numbers, underscores, or
periods; the server normalizes it to lowercase and checks availability/reserved
names. Surface `409 USERNAME_UNAVAILABLE` and validation errors.

- Bio is at most 240 characters; city and profession are at most 255 characters.
- Country uses a three-letter ISO 3166-1 alpha-3 code. Birth date is an ISO
  `YYYY-MM-DD` date from year 0001 through today in UTC. `showAge` must be a boolean
  when sent, never `null`.
- Social inputs are usernames, not links. A leading `@` is accepted and removed.
  Instagram and Threads allow letters, digits, periods, and underscores; Facebook
  allows letters, digits, and periods; X allows letters, digits, and underscores.
  Maximum submitted lengths are 30 for Instagram, 51 for Facebook, 16 for X, and
  31 for Threads, including any leading `@`; normalized username limits are 30,
  50, 15, and 30 respectively. The server normalizes to lowercase.
- Map `socialAccounts.instagram` back to `instagramUsername` in the write payload,
  likewise for `facebookUsername`, `xUsername`, and `threadsUsername`.
- **Do not treat `PUT` as a generic partial update.** Omitted or null social fields
  and `countryCode` clear those values. Load the complete profile before editing and
  send the current social usernames and country along with edits to avoid accidental
  data loss. Empty social inputs clear them. For `profession` and `birthDate`,
  omission preserves the existing value and explicit `null` clears it; omission of
  `showAge` preserves it. An empty city clears it. Username, bio, city, and visibility
  are preserved when omitted or null; the current backend does not clear bio when
  an empty string is sent. Do not promise unsupported clearing behavior.
- Profile picture URLs, when present, are authenticated backend URLs. Display them
  using the existing authenticated image handling; do not invent admin upload or
  delete-picture endpoints.

## UX and acceptance criteria

- Provide a navigable admin screen with account listing, profile search, exact
  username lookup, account/profile details, create/edit forms, librarian grant and
  revoke actions, and confirmed account deactivation.
- Make loading, empty, not-found, validation, conflict, permission, and unexpected
  error states explicit. Avoid duplicate submissions, preserve form input on failure,
  and refresh affected data after successful changes.
- Add focused tests using existing frontend tooling: role guard and `401`/`403`;
  both pagination item types and boundaries; combined search parameters and reset;
  username lookup; profile create/update including preservation of social/country
  fields; `404`/`409`/validation errors; role restrictions; and deactivation with
  `204` and refresh. Verify CSRF/credentials through the existing API client.
- Do not add backend endpoints or assume functionality not listed above. Run the
  relevant frontend tests and build, and report any blockers.