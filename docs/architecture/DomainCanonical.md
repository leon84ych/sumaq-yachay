# Canonical domain entry and Learn state: backend design

## 1. Purpose and scope

Define the PostgreSQL representation and proposed HTTP contract for a personal
book's domain entries and their Remember/Learn state. **This is a backend
implementation specification, not an API that exists today.** The current
[Swagger definition](../swagger/swagger.json) does not define these endpoints.

The backend stores the shared domain fields and `FeedState` fields in **one
`domain_entry` table**. Its `specific_data` JSONB column contains **only fields
specific to that domain type**. A field must never be stored both in a column and
in `specific_data`. Catalog edits and Learn updates have separate write paths.

The frontend downloads backend pages of **50 entries** into IndexedDB and uses
the local copy for Catalog and Learn. The Learn screen currently selects local
display batches of 20; that is separate from the backend download page size.

This design is based on the existing
[shared models](../../src/app/features/domain/shared/model/domain-shared-model.ts),
[domain types](../../src/app/features/catalog/book-detail/models/domain-sheet-config.ts),
[Learn feed](../../src/app/features/learn/services/learn-feed.service.ts), and
[review service](../../src/app/features/domain/shared/domain-entry-footer/domain-entry-review.service.ts).

## 2. Identity, ownership and representation

- Each entry belongs to exactly one **personal catalog book**. `book_id` is the
  UUID of the existing catalog book, not the shared master-catalog ID.
- A user's session determines the caller. The backend checks that the caller may
  access the book and its entries on every request. Never accept an owner ID
  supplied by the client as authorization.
- Identity is `(book_id, domain_type, id)`. `id` is an immutable client-generated
  string, allowing current offline IDs such as `bookId_CONCEPTS_timestamp` and
  existing imported IDs. IDs may repeat in different books or domain types.
- The frontend currently uses `bookRow` and `itemRow` for Sheets compatibility.
  `item_row` is a stable positive book-and-domain-scoped ordinal; assign it
  transactionally, never reuse it, and preserve imported values. It is not the
  primary key. Obtain `bookRow` from the catalog book's own row, not a duplicate
  column in this table.
- `book` and `author` are display context read from the catalog book. Do not copy
  them into this table or JSON. `contributor` is the entry's existing free-text
  attribution, not an authenticated user ID.
- `syncStatus` is local device/queue state, not backend domain data; never persist
  it in this table or JSON. The client derives its own state.
- Use ISO-8601 UTC timestamps in the API. Database timestamps are
  `timestamptz`. `created_at` and `content_updated_at` are server managed;
  Learn-only updates must not change content timestamps. A controlled import
  should preserve valid existing `created`/`updated` values where available;
  ordinary clients cannot set these server-managed fields.

## 3. PostgreSQL table

The following is normative logical DDL. Add a foreign key from `book_id` to the
actual personal catalog book table and its UUID key in the backend migration;
the catalog's physical table name is not specified here.

```sql
CREATE TABLE domain_entry (
    book_id uuid NOT NULL,
    domain_type varchar(32) NOT NULL,
    id varchar(255) NOT NULL,
    item_row bigint NOT NULL CHECK (item_row > 0),

    -- Shared domain metadata
    page text,
    tags text[] NOT NULL DEFAULT '{}',
    contributor text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    content_updated_at timestamptz NOT NULL DEFAULT now(),
    content_version bigint NOT NULL DEFAULT 0 CHECK (content_version >= 0),

    -- Fields used by more than one domain type
    name text,
    title text,
    term text,
    definition text,
    description text,
    color text,
    entry_type text,
    relation_type text,
    directed boolean,

    -- Only fields unique to a particular domain type
    specific_data jsonb NOT NULL DEFAULT '{}'::jsonb,

    -- FeedState: present on this same row, never inside specific_data
    affinity double precision,
    forgotten bigint NOT NULL DEFAULT 0 CHECK (forgotten >= 0),
    recalled bigint NOT NULL DEFAULT 0 CHECK (recalled >= 0),
    feed_interval_days bigint NOT NULL DEFAULT 1
        CHECK (feed_interval_days BETWEEN 1 AND 4503599627370496),
    ease_factor double precision,
    complexity integer CHECK (complexity BETWEEN 1 AND 10),
    last_seen timestamptz,
    last_review timestamptz,
    feed_version bigint NOT NULL DEFAULT 0 CHECK (feed_version >= 0),
    feed_updated_at timestamptz,

    PRIMARY KEY (book_id, domain_type, id),
    UNIQUE (book_id, domain_type, item_row),
    CHECK (domain_type IN (
      'INDEX', 'CONCEPTS', 'QUOTES', 'PASSAGES', 'CHARACTER', 'PLACES',
      'BOOK_EVENTS', 'RELATIONS', 'ASSOCIATIONS', 'GLOSARY', 'NOTES', 'QUESTIONS'
    )),
    CHECK (jsonb_typeof(specific_data) = 'object'),
    CHECK (NOT (specific_data ?| ARRAY[
      'id', 'bookId', 'domainType', 'itemRow', 'bookRow', 'book', 'author',
      'page', 'tags', 'contributor', 'syncStatus', 'created', 'updated',
      'createdAt', 'contentUpdatedAt', 'contentVersion', 'feedVersion',
      'feedUpdatedAt', 'name', 'title', 'term', 'definition', 'description',
      'color', 'type', 'entryType', 'relationType', 'directed', 'affinity',
      'forgotten', 'recalled', 'interval', 'feedIntervalDays', 'easeFactor',
      'complexity', 'lastSeen', 'lastReview', 'feedState'
    ]))
);

CREATE INDEX domain_entry_book_type_order
    ON domain_entry (book_id, domain_type, item_row, id);
CREATE INDEX domain_entry_book_created_order
    ON domain_entry (book_id, created_at, domain_type, id);
```

`name`, `title`, `term`, `definition`, `description`, `color`, `type`,
`relationType`, and `directed` are promoted because they appear in multiple
domain types. `type` maps to SQL `entry_type`; `relationType` maps to
`relation_type`. They are nullable when not applicable. Apply per-type
requiredness, length and enum rules in backend validation. Preserve the existing
frontend limits where defined; do not silently truncate content. In particular,
`page` is text, because values may contain ranges such as `12-14`.

The keys forbidden in `specific_data` above apply at its **top level**. Nested
objects belonging to a specific field, such as a question option with its own
`id`, remain valid. Enforce an allowlist per `domain_type` as well, rejecting
unknown or misplaced keys rather than silently discarding them.

`FeedState` fields use the frontend's names on the wire: `interval` is integer
days mapped to `feed_interval_days`; `easeFactor`, `lastSeen`, and `lastReview`
map to their snake-case columns. Zero counters and interval 1 are equivalent to
the frontend's defaults for absent values. `affinity` and `easeFactor` may be
null; validate finite values without inventing ranges. `complexity` is nullable
or 1–10. An interval is a positive power of two; enforce this in validation.
`lastSeen` and `lastReview` are independent nullable timestamps.
Counts must not exceed JavaScript's maximum safe integer (`9007199254740991`);
the interval is limited to the largest power of two within that range.

`INDEX` and `QUESTIONS` are not currently in the Learn feed. Question-specific
`Learnable.repetitions` and review `history` are **not FeedState** and must not
be smuggled into `specific_data`; model their persistence separately when the
quiz backend contract is designed. `NOTES` is shown in Learn today, but its
current Drive feed-sync path does not persist review state; the new contract
must support notes without claiming that the current client already does so.

## 4. Domain-specific JSON allowlists

Only the keys in the last column go in `specific_data`. The shared columns
listed in the middle are not repeated there. Missing optional fields may be
omitted. Use native JSON arrays and booleans, not Sheets pipe-delimited strings.
The spelling of domain types preserves existing frontend values.

| `domainType` | Applicable promoted columns | Allowed `specific_data` keys |
| --- | --- | --- |
| `INDEX` | `name` | `parentId` |
| `CONCEPTS` | `term`, `definition` | `category` |
| `QUOTES` | `title` | `quote`, `analysis` |
| `PASSAGES` | `title` | `passageText` |
| `CHARACTER` | `name`, `description`, `color` | `roleType`, `role`, `nature` |
| `PLACES` | `name`, `type`, `description`, `color` | `nature`, `coordinates` |
| `BOOK_EVENTS` | `description`, `color` | `mainCharacterId`, `secondaryCharacterIds`, `placeId`, `followsEventIds`, `dateTimeStart`, `dateTimeEnd`, `dateLabel`, `eventOrder`, `event` |
| `RELATIONS` | `relationType`, `directed`, `description`, `color` | `sourceCharacterId`, `targetCharacterId` |
| `ASSOCIATIONS` | `relationType`, `directed`, `description`, `color` | `sourceConceptId`, `targetConceptId` |
| `GLOSARY` | `term`, `definition` | `language`, `partOfSpeech`, `etymology`, `synonyms`, `antonyms`, `contextSentence` |
| `NOTES` | `title`, `type`, `color` | `text` |
| `QUESTIONS` | `type` | `question`, `answer`, `options`, `sourceDomain`, `sourceRowId`, `sourceTerm`, `difficulty`, `aiGenerated` |

`INDEX.parentId`, character/place/event IDs, relation endpoints and question
source IDs reference entries in the **same personal book**. Validate referenced
type and ownership transactionally; a bare ID is scoped by the field's expected
domain. Coordinate reference creation and deletion with row locks or equivalent
database constraints so concurrent requests cannot create dangling references.
A question's `sourceDomain` identifies the type of `sourceRowId`.
Reject cycles and enforce the existing maximum of five levels for INDEX.
For imported events, map legacy `followsEventId` to `followsEventIds`; do not
persist both. Reject deleting an entry while live references depend on it, with
a descriptive `409`; do not leave dangling references.

Example persisted/API representation (not a second copy of shared data):

```json
{
  "id": "book_CONCEPTS_1700000000000",
  "bookId": "8b730371-05aa-4000-8000-000000000001",
  "domainType": "CONCEPTS",
  "itemRow": 1,
  "page": "12-14",
  "tags": ["learning"],
  "contributor": "Reader",
  "term": "Retrieval practice",
  "definition": "Recalling information from memory.",
  "specificData": { "category": "Learning" },
  "feedState": {
    "affinity": null,
    "forgotten": 1,
    "recalled": 3,
    "interval": 8,
    "easeFactor": null,
    "complexity": null,
    "lastSeen": "2027-01-01T10:00:00Z",
    "lastReview": "2027-01-01T10:05:00Z"
  },
  "contentVersion": 2,
  "feedVersion": 4,
  "createdAt": "2027-01-01T09:00:00Z",
  "contentUpdatedAt": "2027-01-01T09:30:00Z",
  "feedUpdatedAt": "2027-01-01T10:05:00Z"
}
```

`feedState` is a **response DTO grouping**, not a JSONB column. Each of its
properties is read from the corresponding table column.

## 5. Catalog CRUD API

All paths below are proposals under `/api/v1`. Requests use the existing
session-cookie authentication, credentials and CSRF conventions. Successful
JSON responses use `{ \"status\": \"success\", \"data\": ... }`; errors use the
backend's error envelope, including field errors where applicable.

| Operation | Endpoint | Contract |
| --- | --- | --- |
| List for a book | `GET /catalog/{bookId}/domain-entries?limit=50&cursor=...&domainType=...` | Return up to 50 authorized entries, including content and current FeedState. `domainType` is optional. |
| Read one | `GET /catalog/{bookId}/domain-entries/{domainType}/{id}` | Return one entry and both versions; 404 if unavailable to the caller. |
| Create | `POST /catalog/{bookId}/domain-entries` | Client sends immutable `id`, `domainType`, shared editable columns and `specificData`; server assigns `itemRow`, initializes FeedState and returns 201. |
| Update content | `PATCH /catalog/{bookId}/domain-entries/{domainType}/{id}` | Require `If-Match` containing `contentVersion`. Change only supplied editable content fields, never FeedState; return the updated entry. |
| Delete | `DELETE /catalog/{bookId}/domain-entries/{domainType}/{id}` | Require `If-Match` with `contentVersion`; delete the row including its FeedState, subject to reference checks. Return 204. |

Create is idempotent for a retry of the same identity and identical creation
payload: return the existing entry without creating a duplicate. If that identity
already has different content, return 409. Content PATCH rejects immutable IDs,
server-owned metadata, `feedState` and every individual FeedState field. An
absent PATCH field is unchanged; explicit `null` clears a nullable column or
optional specific key; `specificData` is a complete replacement object when
supplied. `tags` is a complete array replacement. Validate the entire resulting
entry before writing it in one transaction. A stale `If-Match` returns 412 and
the client must retain its pending local edit.

List responses use `data: { \"items\": [...], \"nextCursor\": \"...\" }`;
`nextCursor` is null at the end. Default and maximum `limit` are 50; reject
larger or invalid limits. Order by immutable `(created_at, domain_type, id)`
for a book and bind opaque cursors to the user, book, filters and order.
Pagination is not a point-in-time snapshot: concurrent inserts/deletes can
change the result. A complete refresh must use a server-issued snapshot or a
change-feed/tombstone protocol before deleting local records absent from a
download. Until such a protocol exists, merge pages without treating absence as
deletion; never overwrite pending local content or pending Learn state.

## 6. Learn-only synchronization

### Local operation

Learning reads and changes the IndexedDB copy first. Showing a card updates
`lastSeen` and may update `interval`; pressing **forgotten** or **recalled**
updates only the corresponding count, `interval`, and `lastReview`. The current
rules normalize intervals to powers of two, use a minimum of 1 day, halve on
forgotten, double on recalled, and cap at the user's configured maximum
(currently default 256 days). Displaying a due item without a review since its
last display may also double its interval. Preserve these semantics; do not
replace them with SM-2 or claim that `easeFactor` is currently used.

Persist pending Learn changes durably in IndexedDB and coalesce them per entry.
Flush on a configurable sync schedule, explicit sync, or reconnect—not one
network write for every click. The backend does not calculate the client
schedule for an ordinary successful snapshot write. A pending local create must
be acknowledged before syncing its Learn state; deletion cancels or resolves
pending state according to the final deletion outcome.

### Separate update operation

`POST /catalog/{bookId}/domain-entries/feed-state:sync` accepts **1–50 entries**
for one book. This is the only Learn write operation; it cannot change content.
For each entry send its `domainType`, `id`, `expectedFeedVersion`, a client UUID
`mutationId`, and a complete `feedState` snapshot. Omit server-managed fields.

```json
{
  "items": [
    {
      "domainType": "CONCEPTS",
      "id": "book_CONCEPTS_1700000000000",
      "expectedFeedVersion": 4,
      "mutationId": "9613c1b6-6b28-4226-8c22-000000000001",
      "feedState": {
        "affinity": null,
        "forgotten": 1,
        "recalled": 4,
        "interval": 16,
        "easeFactor": null,
        "complexity": null,
        "lastSeen": "2027-01-02T10:00:00Z",
        "lastReview": "2027-01-02T10:05:00Z"
      }
    }
  ]
}
```

Reject duplicate entry identities or mutation IDs within a batch. Validate
ownership, domain, fields, numeric bounds, timestamp formats and the expected
version. Reject any content field or unknown key. Each item runs in its own
transaction: lock its row, check idempotency and version, update **only**
FeedState columns, increment `feed_version`, set `feed_updated_at`, and record
the mutation result atomically. `content_version`, all content columns and
`content_updated_at` remain unchanged. Other valid items may succeed if one
fails; return HTTP 200 with one result per input in the same order:

```json
{
  "status": "success",
  "data": {
    "items": [
      {
        "mutationId": "9613c1b6-6b28-4226-8c22-000000000001",
        "id": "book_CONCEPTS_1700000000000",
        "domainType": "CONCEPTS",
        "status": "applied",
        "appliedFeedVersion": 5,
        "feedVersion": 5,
        "feedState": {
          "affinity": null, "forgotten": 1, "recalled": 4, "interval": 16,
          "easeFactor": null, "complexity": null,
          "lastSeen": "2027-01-02T10:00:00Z",
          "lastReview": "2027-01-02T10:05:00Z"
        }
      }
    ]
  }
}
```

Per-item statuses are `applied`, `alreadyApplied`, `conflict`, `notFound`,
`forbidden`, or `invalid`; errors include a code and, for invalid fields,
field-level details. A conflict includes the current `feedState` and
`feedVersion`. A top-level malformed request or failed authentication fails the
whole request (400 or 401). Authorize the book before returning entry details.

### Retries and concurrent devices

- Persist `(authenticated owner, mutationId, target identity, request fingerprint,
  expectedFeedVersion, appliedFeedVersion)` in a separate idempotency ledger.
  The fingerprint identifies the canonical request; do not store the FeedState
  snapshot or duplicate its values in the ledger.
  Check it before checking the version. An identical retry returns
  `alreadyApplied` with its original `appliedFeedVersion` and the row's current
  `feedVersion`/`feedState`; reusing the ID for a different payload is invalid.
  Keep ledger records for the lifetime of the entry so an offline retry cannot
  accidentally apply twice. Handle concurrent duplicate requests atomically.
- A version mismatch must not overwrite remote state. Return `conflict`; retain
  local pending work and the server state. Keep an ordered durable local journal
  of unsynced shown/review actions, their timestamps and the maximum interval
  used. Rebase those actions on the returned server state, in their original
  local order, then send a new snapshot with the new expected version and a new
  mutation ID. Previously acknowledged actions must not be replayed.
- Cross-device actions are resolved in **server commit order**, not guaranteed
  chronological device order. On rebase, counts are incremented once for each
  still-pending review; replay interval transitions in local order and never
  move `lastSeen` or `lastReview` backwards. Surface an unresolved conflict to
  the user if the client cannot replay the journal; do not silently choose a
  last writer. This is a proposed synchronization behavior that requires new
  frontend implementation.
- Keep actions created while a request is in flight in a later local revision.
  An acknowledgement clears only the actions included in that mutation, never
  later changes. Retry uncertain requests with the **same** mutation ID and
  exact snapshot until their result is known; only create a new mutation ID
  after a definite conflict.

## 7. Learn reads and operational requirements

The book list operation in section 5 supplies the same canonical entries and
FeedState used by Learn. For a multi-book download, add
`GET /domain-entries?bookId=...&bookId=...&limit=50&cursor=...`; authorize every
requested book and use the same response and pagination guarantees, ordered by
`(created_at, book_id, domain_type, id)` to include the book tie-breaker. The client
then filters its local cache to studying books and performs current Learn
selection locally. Do not turn each card display into a backend read.

All writes and list filters must be scoped to the authenticated user's books.
Protect cookie-authenticated mutations with CSRF, enforce request size limits,
and return explicit 400/401/403/404/409/412 errors as appropriate. Do not log
entry content or personal study data unnecessarily. Index further query
patterns only after measurement.

## 8. Acceptance criteria

1. A page of 50 maps to local entries without a shared property duplicated in
   `specific_data`; every domain type round-trips its allowed specific fields.
2. Catalog create, read, content PATCH and delete enforce ownership, domain
   validation, immutable IDs, reference integrity and optimistic concurrency.
3. Catalog updates leave every FeedState column/version unchanged; Learn sync
   leaves every content column/version unchanged, even on concurrent writes.
4. An offline user can make multiple local reviews, reconnect and sync a batch;
   retries cannot double-apply, stale versions cannot erase another device's
   work, and later in-flight local changes remain pending.
5. Multi-page reads and refreshes do not silently delete unsynced local data;
   empty results and malformed responses are distinguishable.
6. Tests cover each JSON allowlist, role/ownership isolation, reference
   validation, both update boundaries, 50-item limits, retries, concurrent
   revisions, conflicts, deletion and unavailable entries.