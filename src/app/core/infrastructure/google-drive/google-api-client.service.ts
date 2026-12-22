import { inject, Injectable } from '@angular/core';
import { GoogleAuthService } from '../../../features/authentication/services/google-auth-service';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
const GET_CACHE_TTL_MS = 5_000;

@Injectable({ providedIn: 'root' })
export class GoogleApiClientService {
  private readonly auth = inject(GoogleAuthService);
  private readonly getCache = new Map<string, { expiresAt: number; value: Promise<unknown> }>();

  drive<T>(path: string, init?: RequestInit): Promise<T> {
    return this.request<T>(`${DRIVE_API}${path}`, init);
  }

  sheets<T>(spreadsheetId: string, path: string, init?: RequestInit): Promise<T> {
    return this.request<T>(`${SHEETS_API}/${encodeURIComponent(spreadsheetId)}${path}`, init);
  }

  async request<T>(url: string, init: RequestInit = {}): Promise<T> {
    const token = await this.auth.getAccessToken();
    const method = (init.method ?? 'GET').toUpperCase();
    if (method !== 'GET') this.invalidateSpreadsheet(url);
    const key = `${token}:${url}`;
    if (method === 'GET') {
      const cached = this.getCache.get(key);
      if (cached && cached.expiresAt > Date.now()) return cached.value as Promise<T>;
    }
    const request = this.performRequest<T>(url, init, token);
    if (method === 'GET') {
      this.getCache.set(key, {
        expiresAt: Date.now() + GET_CACHE_TTL_MS,
        value: request,
      });
      void request.catch(() => {
        if (this.getCache.get(key)?.value === request) this.getCache.delete(key);
      });
    }
    return request;
  }

  private async performRequest<T>(url: string, init: RequestInit, token: string): Promise<T> {
    const response = await fetch(url, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        Authorization: `Bearer ${token}`,
      },
    });
    if (response.status === 401) {
      this.auth.handleUnauthorized();
      throw new Error(
        'Google authorization expired. Reconnect and retry; local changes were preserved.',
      );
    }
    if (!response.ok) {
      let detail = '';
      try {
        const body = (await response.json()) as { error?: { message?: string } };
        detail = body.error?.message ? `: ${body.error.message}` : '';
      } catch {
        detail = '';
      }
      throw new Error(`Google API request failed (${response.status})${detail}`);
    }
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  }

  private invalidateSpreadsheet(url: string): void {
    const match = url.match(/\/spreadsheets\/([^/?]+)/);
    if (!match) return;
    const spreadsheetId = match[1];
    for (const key of this.getCache.keys()) {
      if (key.includes(`/spreadsheets/${spreadsheetId}`)) this.getCache.delete(key);
    }
  }
}
