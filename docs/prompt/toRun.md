# Validation & Troubleshooting Prompt for GitHub Copilot

You are helping me audit and fix Google authentication, CORS handling, and Google Apps Script integration for my **Sumaq Yachay** web application (Angular frontend hosted on GitHub Pages at `https://leon84ych.github.io` and local dev at `http://localhost:4200`, backed by a Google Apps Script `/exec` web app).

Please inspect the codebase and validate **all** of the following areas thoroughly, reporting exact issues, root causes, and concrete fixes:

## 1. Google Identity Services (`gsi/client`) Loading & CORS (`https://leon84ych.github.io`)
- Check how `https://accounts.google.com/gsi/client` is loaded in `index.html` and/or dynamically in TypeScript/Angular services.
- Verify that `gsi/client` is loaded via a `<script>` tag (not fetched via `fetch()`/XHR expecting CORS headers) and check if any Service Worker, PWA cache/intercept logic, HTTP interceptor, or build/base-href configuration breaks or alters script loading on `https://leon84ych.github.io`.
- Verify how the Google OAuth 2.0 Web `Client ID` is configured/passed in the Angular app and document what must match in Google Cloud Console:
  - **Authorized JavaScript origins**: `https://leon84ych.github.io` and `http://localhost:4200` (no trailing slash).
  - **OAuth consent screen**: publishing status and test users if not yet verified for public access.

## 2. Google Apps Script Backend (`doGet`, `doPost`, `verifyGoogleToken`, `appsscript.json`)
- Audit `doGet(e)` and `doPost(e)` routing and error responses:
  - Read operations should route through `doGet` -> `Router.routeGet(e.parameter)`.
  - Write/mutation operations (such as `CREATE_SHEET` or row updates) should route through `doPost` -> `Router.routePost(payload)` (not mismatched HTTP verbs or query-only payloads if `doPost` expects a JSON body).
- Audit `verifyGoogleToken(idToken)` and authorization:
  - Confirm `idToken` presence, validation against `https://oauth2.googleapis.com/tokeninfo?id_token=...`, `email` claim presence, case-normalized lookup in authorized users/roles (`ALLOWED_EMAILS` / `USER_ROLES`), and optional `aud` (`Client ID`) / `email_verified` checks.
  - Ensure callers handle the return shape consistently (e.g., `{ email, role }` vs. string) and no undefined modules (such as `AuthModule`) are referenced without definition.
- Audit `appsscript.json` (`webapp.executeAs`, `webapp.access`, `oauthScopes`) and remind me when a **New version** deployment (`Deploy -> Manage deployments -> Edit -> New version -> Deploy`) and re-authorization (`testPermissions`) are required after scope/code changes.

## 3. Browser `fetch()` / CORS Behavior & Client-Side UX Notices
- Check how `DomainDataApiService` and `DomainDataService` call the Apps Script `/exec` URL (`GET` vs. `POST`, headers, `idToken` handling, and error catching).
- Note how browsers behave with Google Apps Script `/exec` endpoints and cross-origin requests from `http://localhost:4200` and `https://leon84ych.github.io` (including preflight/redirect/network failures vs. opening `/exec` directly in a top-level browser tab to grant permissions).
- Verify or propose client-side error mapping and UI notices/banners so users get clear guidance when:
  - Sign-in or token refresh is required (`missing idToken` / expired token).
  - Interactive Google permission consent or a newer Apps Script deployment version is needed (`Failed to fetch`, permission/authorization errors).

## Expected Output Format
1. **Findings & Root Causes** (grouped by Frontend/GSI/CORS, Angular API/UX, and Google Apps Script Backend).
2. **Code & Configuration Fixes** (exact file paths, clean diffs/snippets, and step-by-step verification checklist for Google Cloud Console + Apps Script deployments + GitHub Pages).