# Configuration

Open **Settings** in the top navigation to configure your workspace.

## Appearance and language

- **Theme:** choose Light or Dark. The application and manual update together.
- **Text Size:** decrease or increase the reading size.
- **Language:** select English or Spanish. The manual switches to the matching translation of the current topic when available.

These preferences are saved in this browser.

## Backend configuration

The persistence backend is selected by the application deployment, not by Settings.

The administrator configures `src/environments/environment.ts` with one of these options:

### Google Drive (default)

Leave `googleClientId` empty:

```typescript
googleClientId: ''
```

The application uses the Google Drive and Sheets APIs directly with your Google account. It creates
the required application folders and spreadsheets in your Drive when needed. The deployment must
provide a valid `googleClientId` and authorize its origin in Google Cloud.

### Google Drive API

Set `googleClientId` to the deployed Web App URL:

```typescript
googleClientId: 'https://script.google.com/macros/s/DEPLOYMENT_ID/exec'
```

When the URL is present, the application uses the Drive adapters and Google ID-token authentication.
The URL must end in `/exec`; users cannot change it from Settings.

Drive requests have a **one-minute (60-second)** timeout. Allow the request to finish, especially when
using **Clone Master Catalog**; do not repeatedly submit while it is pending.

## Try local sample data

When the Catalog has no available books, select **Load Sample Data** in its empty state and confirm
the warning. Sample data and edits are stored on this device; requests are not sent to the
application server while this mode is enabled.

Samples are added once, so edited or deleted samples are not restored when you switch modes.
After clearing all local data, enable sample mode again to load a fresh copy.

## Clear local data

**Delete all local data** removes the local browser database after confirmation. Server data is not changed. Preserve any local-only work before deleting, and refresh the page before syncing again.

## Connection problems

Check your connection, the deployed web app URL, your sign-in status, and access permissions. If you expect remote data, make sure Local Sample Data is disabled.