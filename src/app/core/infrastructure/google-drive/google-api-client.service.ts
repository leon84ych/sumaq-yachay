import { inject, Injectable } from '@angular/core';
import { GoogleAuthService } from '../../../features/authentication/services/google-auth-service';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';

@Injectable({ providedIn: 'root' })
export class GoogleApiClientService {
  private readonly auth = inject(GoogleAuthService);

  drive<T>(path: string, init?: RequestInit): Promise<T> {
    return this.request<T>(`${DRIVE_API}${path}`, init);
  }

  sheets<T>(spreadsheetId: string, path: string, init?: RequestInit): Promise<T> {
    return this.request<T>(
      `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}${path}`,
      init,
    );
  }

  async request<T>(url: string, init: RequestInit = {}): Promise<T> {
    const token = await this.auth.getAccessToken();
    const response = await fetch(url, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        Authorization: `Bearer ${token}`,
      },
    });
    if (response.status === 401) {
      this.auth.handleUnauthorized();
      throw new Error('Google authorization expired. Reconnect and retry; local changes were preserved.');
    }
    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json() as { error?: { message?: string } };
        detail = body.error?.message ? `: ${body.error.message}` : '';
      } catch {
        detail = '';
      }
      throw new Error(`Google API request failed (${response.status})${detail}`);
    }
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  }
}
