# User profile API

All profile paths require an authenticated session. Profile updates and image operations
also require `X-XSRF-TOKEN`.

## Endpoints

| Request | Result |
| --- | --- |
| `GET /api/v1/profiles?search={username}` | Search usernames |
| `GET /api/v1/profiles/me` | Creates or retrieves the signed-in user's profile |
| `POST /api/v1/profiles/me` | Creates or updates the signed-in user's profile |
| `PUT /api/v1/profiles/me` | Replaces editable profile fields |
| `GET /api/v1/profiles/{userId}` | Retrieves a profile allowed by its visibility |
| `GET /api/v1/profiles/by-username/{username}` | Retrieves a full or limited profile by username |
| `GET /api/v1/profiles/by-username/{username}/picture` | Retrieves a discoverable profile picture |
| `GET /api/v1/profiles/username-availability?username=...` | Returns availability |
| `PATCH /api/v1/profiles/me/username` | Updates only the username |
| `PATCH /api/v1/profiles/me/visibility` | Updates only visibility |
| `POST /api/v1/profiles/me/picture` | Multipart upload using field `file` |
| `DELETE /api/v1/profiles/me/picture` | Removes the profile picture |
| `GET /api/v1/profiles/{userId}/picture` | Retrieves an allowed profile picture |

## Profile discovery

The frontend provides search at `/users` and opens results at `/users/{username}`.
The existing ID-based profile routes remain available.

Authenticated users can search by a case-insensitive substring of the platform
username. `search` is required and must contain 1–30 letters, numbers, underscores,
or periods. Underscores and periods are matched literally; wildcard syntax is not
supported. Profiles without a username are not
included. Results are ordered by username and returned in the existing success
envelope as `data.rows`, `data.page`, `data.pageSize`, `data.totalItems`, and
`data.totalPages`. `page` is 1-based (default 1, maximum 100,000); `pageSize`
defaults to 50 and is limited to 200.

Username lookup is case-insensitive and returns `404` when no profile matches.
Search and username lookup return full profile information for public profiles and
for the owner. For other users' `PRIVATE` and `READING_CLUBS_ONLY` profiles, they
return only `username`, `profilePictureUrl`, and `countryCode`; optional values may
be omitted. Biography, city, social accounts, visibility and internal IDs are not
included.

**Privacy:** any authenticated user can discover the username, country and picture
of a named private or reading-club-only profile. The username-based picture endpoint
serves that picture without exposing its storage path. It returns `404` if no
picture exists, and requires a session. The existing ID-based profile and picture
endpoints retain their visibility restrictions. Picture responses are marked
`Cache-Control: no-store`. Username-based picture URLs change when the username
changes.

## Profile fields

The frontend expects the replace/update body to accept:

- `username`: 3-30 lowercase-compatible characters (`a-z`, `0-9`, `_`, `.`)
- `bio`: at most 240 characters
- `profession`: at most 255 characters
- `birthDate`: ISO local date (`YYYY-MM-DD`), or null
- `showAge`: boolean controlling whether age appears in the profile
- `instagramUsername`, `facebookUsername`, `xUsername`, `threadsUsername`
- `countryCode`: ISO 3166-1 alpha-3
- `city`
- `visibility`: `PUBLIC`, `PRIVATE`, or `READING_CLUBS_ONLY`

Usernames and social usernames are normalized to lowercase. Social values may include
a leading `@`.

Profile responses provide `socialAccounts` with `instagram`, `facebook`, `x`, and
`threads` usernames. The frontend generates profile links from these usernames.
Invalid account values must be corrected or cleared before saving.

For Colombia (`COL`), city is optional and must match a city from the frontend's
Colombian city list. City selection is unavailable for other countries; existing
saved cities remain unchanged unless the country is changed.

The frontend displays a calculated age only when `showAge` is true and never renders
the birth date to visitors. Hiding fields in the UI is not a privacy boundary: the
backend must also restrict birth-date data in API responses if the exact date is
private. The current frontend calculation requires `birthDate` in a visible profile
response; a backend-computed age would be needed to display age without exposing
the exact date to the browser.

## Storage

Storage is selected by Spring profile:

- `local` or `dev`: store files on local disk under
  `PROFILE_IMAGE_LOCAL_DIRECTORY` (default `./local-data/profile-images`, relative to
  the application working directory). Both profiles also enable the mock Google
  provider, which must be running before the application starts. Never enable either
  development profile in production.
- All other profiles, including the default: set `FIREBASE_STORAGE_BUCKET` to the
  Firebase Storage bucket name and provide Google Application Default Credentials.

The application creates the local directory on upload. Keep it private, writable only
by the application, and outside web-served directories. Local files are served only
through the authenticated profile picture endpoints described above. The default
directory is ignored by Git; configure an appropriate ignore rule for a custom
directory inside the repository.

The database stores only the object path. Switching profiles or changing the local
directory does not migrate files: use separate development and production databases,
or migrate the referenced images before switching storage backends.

Both backends implement `ProfileImageStorage`; additional providers can implement
that interface and be selected through Spring profiles without changing profile API
or service code.

Profile images must be JPEG, PNG, or WebP, no larger than 1 MB, and exactly 512x512.

## Reading-club visibility

This backend does not currently contain a reading-club membership entity or table.
Therefore `READING_CLUBS_ONLY` permits the owner to see the full profile; other
authenticated users receive only the limited discovery fields until a membership
mechanism is available. The ID-based endpoint continues to deny those users access.
