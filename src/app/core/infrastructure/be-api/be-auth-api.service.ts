import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BeCsrfService } from './be-csrf.service';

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
  private readonly csrf = inject(BeCsrfService);
  private readonly baseUrl = environment.backendApiUrl.replace(/\/+$/, '');
  private readonly sessionState = signal<BackendUserProfile | null>(null);
  private sessionVersion = 0;
  private pendingSession: Promise<BackendUserProfile | null> | null = null;

  readonly enabled = this.baseUrl.length > 0;
  readonly session = this.sessionState.asReadonly();

  async signIn(): Promise<void> {
    if (!this.enabled || !this.window) return;
    this.window.location.assign(`${this.baseUrl}/api/auth/google`);
  }

  async currentUser(): Promise<BackendUserProfile | null> {
    try {
      return await this.refreshSession();
    } catch (error) {
      console.error('Failed to restore backend session:', error);
      return null;
    }
  }

  refreshSession(): Promise<BackendUserProfile | null> {
    if (!this.enabled) return Promise.resolve(null);
    if (this.pendingSession) return this.pendingSession;
    const version = ++this.sessionVersion;
    const request = this.loadSession(version);
    this.pendingSession = request;
    void request.then(
      () => { if (this.pendingSession === request) this.pendingSession = null; },
      () => { if (this.pendingSession === request) this.pendingSession = null; },
    );
    return request;
  }

  private async loadSession(version: number): Promise<BackendUserProfile | null> {
    try {
      const user = await firstValueFrom(
        this.http.get<BackendUserProfile>(`${this.baseUrl}/api/auth/me`, {
          withCredentials: true,
        }),
      );
      if (version !== this.sessionVersion) return this.sessionState();
      this.sessionState.set(user);
      return user;
    } catch (error) {
      if (version !== this.sessionVersion) return this.sessionState();
      this.sessionState.set(null);
      if (error instanceof HttpErrorResponse && error.status === 401) return null;
      throw error;
    }
  }

  clearSession(): void {
    this.sessionVersion++;
    this.pendingSession = null;
    this.sessionState.set(null);
  }

  async logout(): Promise<void> {
    if (!this.enabled) return;
    try {
      await firstValueFrom(
        this.http.post<void>(`${this.baseUrl}/api/auth/logout`, null, {
          withCredentials: true,
          headers: this.csrf.headers(),
        }),
      );
    } finally {
      this.clearSession();
    }
  }
}
