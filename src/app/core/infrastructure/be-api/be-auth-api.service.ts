import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface BackendUserProfile {
  id: string;
  provider: string;
  providerSubject: string;
  email: string;
  name: string;
  pictureUrl: string;
  role: string;
}

@Injectable({ providedIn: 'root' })
export class BeAuthApiService {
  private readonly http = inject(HttpClient);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly baseUrl = environment.backendApiUrl.replace(/\/+$/, '');

  readonly enabled = this.baseUrl.length > 0;

  async signIn(): Promise<void> {
    if (!this.enabled || !this.window) return;
    this.window.location.assign(`${this.baseUrl}/api/auth/google`);
  }

  async currentUser(): Promise<BackendUserProfile | null> {
    if (!this.enabled) return null;
    try {
      return await firstValueFrom(
        this.http.get<BackendUserProfile>(`${this.baseUrl}/api/auth/me`, {
          withCredentials: true,
        }),
      );
    } catch {
      return null;
    }
  }

  async logout(): Promise<void> {
    if (!this.enabled) return;
    const csrfToken = this.cookie('XSRF-TOKEN');
    const headers = csrfToken ? new HttpHeaders({ 'X-XSRF-TOKEN': csrfToken }) : new HttpHeaders();
    await firstValueFrom(
      this.http.post<void>(`${this.baseUrl}/api/auth/logout`, null, {
        withCredentials: true,
        headers,
      }),
    );
  }

  private cookie(name: string): string | null {
    const encodedName = `${encodeURIComponent(name)}=`;
    const match = this.window?.document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(encodedName));
    return match ? decodeURIComponent(match.slice(encodedName.length)) : null;
  }
}
