export const environment = {
  // Change to 'gas' to keep using the Apps Script adapter, or 'google-drive' for Drive/Sheets API.
  persistenceProvider: 'google-drive' as 'gas' | 'google-drive',
  googleClientId:
    '893818536709-k4m6pqgihkr146oteca8p3vr7b8auh55.apps.googleusercontent.com',
} as const;
