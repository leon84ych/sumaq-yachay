# Management module architecture

The standard for every search-and-maintain screen under
`src/app/features/managment/`. The reference implementation is
[`admin-profiles`](../../src/app/features/managment/admin-profiles).
Where an older feature prompt disagrees on the search form, results, row actions
or sorting, this document wins.

Rules marked **MUST** are checked by the
[management-module agent](../../.github/agents/management-module.agent.md).

## 1. Structure

One component per responsibility, plus a container that only coordinates them.

```
<module>/
├── <module>.component.ts        # container: which screen is shown, focus, notices
├── <module>-api.service.ts      # HTTP only, no UI state
├── <entity>-search/             # search form and results
├── <entity>-results/            # optional: results table, if split from the form
├── <entity>-view/               # read-only detail
└── <entity>-form/ or -edit/     # create and update
```

| Part | Owns | Talks to others through |
| --- | --- | --- |
| Container | Current screen, success notices, focus return | Inputs and outputs |
| Search | Filter form, page, loading, empty and error states | `viewRequested`, `updateRequested` |
| View | One record, its state-changing actions | `editRequested`, `closed`, `changed` |
| Form | Draft values, validation, server field errors | `saved`, `cancelled` |
| API service | Endpoints and types | Promises or cancellable Observables |

Flow:

```
search ──view──▶ view ──edit──▶ form ──saved──▶ view
  ▲                │              │
  └────closed──────┴──cancelled───┘
```

- **MUST** keep the search component in the DOM (`[hidden]`) while view or form is
  shown, so filters and the focus target survive.
- **MUST** return focus to the control that opened a screen or dialog.
- **MUST** refresh the list after a change.

## 2. Search form

One simple form. Nothing runs until the user asks for it.

- **MUST** be a single reactive (or Signal) `<form>`, with no second search form.
  Keep filters visible in one `.form-grid` by default. Master catalog is an
  explicit exception: its less-used fields belong in a collapsed "Advanced
  search" section inside the same form.
- **MUST** search only on submit (button or Enter). No search-as-you-type or
  debounce.
- **MUST** offer exactly two actions: **Search** (submit) and **Reset**. Reset
  empties every field and searches again.
- **MUST** go to page 1 on Search, and search again even if nothing changed.
- **MUST** trim values and omit empty ones from the request.
- **MUST** disable both buttons while loading.
- Order fields from most to least used.
- Page changes use the filters last submitted, not what is currently typed.
- A module that keeps filters and page in the URL keeps doing so.

```html
<form class="panel" [formGroup]="form" (ngSubmit)="search()" novalidate
      [attr.aria-label]="'X.FILTERS' | transloco">
  <div class="form-grid">
    <div class="field">
      <label for="search-name">{{ 'X.NAME' | transloco }}</label>
      <input id="search-name" formControlName="name" />
    </div>
  </div>
  <div class="actions">
    <button type="submit" [disabled]="loading()">{{ 'USER_SEARCH.SEARCH' | transloco }}</button>
    <button type="button" [disabled]="loading()" (click)="reset()">
      {{ 'ADMIN.RESET' | transloco }}
    </button>
  </div>
</form>
```

## 3. Results table

- **MUST** show results in a `<table>`, never a card or `<ul>` list.
- **MUST** wrap it in `<div class="table-scroll" role="region" tabindex="0">`
  labelled by the `<caption>`, so narrow screens can scroll it with a keyboard.
- **MUST** use `<th scope="col">` headers and one `<th scope="row">` per row for
  the record's name.
- **MUST** put row actions in the last column, headed "Actions".
- **MUST** use the shared styles in
  [`management-table.css`](../../src/app/shared/styles/management-table.css).
- **MUST** paginate on the server with `app-pagination`. Each module picks its
  page sizes.
- Show `—` for a missing value. Show an empty message instead of an empty table.

## 4. Sorting

- **MUST** order by exactly one field, ascending. The default is `createdAt ASC`.
- **MUST NOT** offer sort controls or clickable column headers.
- Send `sortBy` and `direction=ASC` only if the endpoint accepts them. Otherwise
  the endpoint itself must already return that order. Never sort one page in the
  browser.

## 5. Icons

Row actions use
[`app-icon-action-button`](../../src/app/shared/components/icon-action-button/icon-action-button.component.ts).

| `icon` | Glyph | Use |
| --- | --- | --- |
| `view` | Eye | Open the record |
| `edit` | Pencil | Update the record |
| `delete` | Trash | Delete or deactivate |
| `copy` | Two sheets | Copy the record elsewhere |

- **MUST** use icon buttons for row actions, never text buttons.
- **MUST** give each an `ariaLabel` naming the action **and** the record.
- **MUST** ask for confirmation in an `alertdialog` before a `delete` or any other
  action that hides or removes data. Cancel has initial focus.
- Hide an action the user may not use; disable it while a request is running.
- Show `delete` only if the backend supports it.
- A new action is a new `icon` value in the shared component, not an inline SVG.
- Form and detail screens keep text buttons.

## 6. States, access and accessibility

- **MUST** show loading, empty and error states; use `role="status"` and
  `role="alert"`.
- **MUST** ignore or cancel stale responses.
- **MUST** clear private results on `401` or `403`.
- The role only hides or shows controls; the backend enforces permissions.
- All text comes from Transloco (`en.json` and `es.json`).
- Screens **MUST** meet WCAG AA and work with a keyboard.

## 7. Applying it to another module

Run the agent with the module folder, for example:
"Apply the management module architecture to
`src/app/features/managment/master-catalog`".

| Module | Status |
| --- | --- |
| `admin-profiles` | Reference |
| `master-catalog` | Applied |
