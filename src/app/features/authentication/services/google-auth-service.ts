import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PermissionService } from '../../../core/services/permission/permission.service';
import { environment } from '../../../../environments/environment';
import { TOKEN_KEY } from '../../../core/infrastructure/gas/gas-constants.constants';
import { ConfigService } from '../../../core/services/config/config.service';

export interface UserProfile {
  name: string;
  email: string;
  picture: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  expires_in?: number;
}

interface GoogleTokenClient {
  requestAccessToken(options?: { prompt?: string }): void;
}

interface GoogleDriveAbout {
  user?: {
    displayName?: string;
    emailAddress?: string;
    photoLink?: string;
  };
}

declare const google: {
  accounts?: {
    id?: {
      initialize(config: {
        client_id: string;
        callback: (response: { credential: string }) => void;
        auto_select?: boolean;
      }): void;
      prompt(): void;
    };
    oauth2?: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (response: GoogleTokenResponse) => void;
        error_callback?: (error: unknown) => void;
      }): GoogleTokenClient;
      revoke(token: string, callback?: () => void): void;
    };
  };
};

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
].join(' ');

@Injectable({ providedIn: 'root' })
export class GoogleAuthService {
  private readonly router = inject(Router);
  private readonly permissionService = inject(PermissionService);
  private readonly configService = inject(ConfigService);
  private tokenClient: GoogleTokenClient | null = null;
  private googleIdInitialized = false;
  private accessTokenExpiresAt = 0;

  // Keep idToken as the public compatibility name; it now contains an in-memory OAuth access token.
  readonly idToken = signal<string | null>(
    this.configService.getPersistenceProvider() === 'gas' ? this.getStoredIdToken() : null,
  );
  readonly currentUser = signal<UserProfile | null>(
    this.configService.getPersistenceProvider() === 'gas'
      ? this.decodeUserFromToken(this.getStoredIdToken())
      : null,
  );
  readonly reconnectRequired = signal(false);
  readonly authError = signal<string | null>(null);

  initializeGoogleIdentity(_ignoredClientId?: string): void {
    if (this.configService.getPersistenceProvider() === 'gas') {
      if (this.googleIdInitialized || !environment.googleClientId) return;
      if (typeof google === 'undefined' || !google.accounts?.id) return;
      google.accounts.id.initialize({
        client_id: environment.googleClientId,
        callback: response => this.handleCredentialResponse(response.credential),
        auto_select: false,
      });
      this.googleIdInitialized = true;
      return;
    }
    if (this.tokenClient || !environment.googleClientId) return;
    if (typeof google === 'undefined' || !google.accounts?.oauth2) return;

    this.tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: environment.googleClientId,
      scope: GOOGLE_SCOPES,
      callback: response => void this.handleTokenResponse(response),
      error_callback: error => {
        console.error('Google OAuth request failed:', error);
        this.authError.set('Google authorization failed.');
      },
    });
  }

  signIn(): void {
    this.initializeGoogleIdentity();
    if (this.configService.getPersistenceProvider() === 'gas') {
      if (!this.googleIdInitialized || typeof google === 'undefined' || !google.accounts?.id) {
        this.authError.set('Google Identity Services is not ready.');
        return;
      }
      google.accounts.id.prompt();
      return;
    }
    if (!this.tokenClient) {
      this.authError.set('Google Identity Services is not ready.');
      return;
    }
    this.authError.set(null);
    this.tokenClient.requestAccessToken({
      prompt: this.reconnectRequired() ? '' : 'consent',
    });
  }

  isSignedIn(): boolean {
    return this.configService.getPersistenceProvider() === 'gas'
      ? Boolean(this.idToken() && this.currentUser())
      : Boolean(this.idToken() && this.accessTokenExpiresAt > Date.now());
  }

  async getAccessToken(): Promise<string> {
    if (this.configService.getPersistenceProvider() === 'gas') {
      const token = this.idToken();
      if (token && !this.isIdTokenExpired(token)) return token;
      throw new Error('Google Apps Script authorization is required.');
    }
    const token = this.idToken();
    if (token && this.accessTokenExpiresAt > Date.now() + 15_000) return token;
    this.reconnectRequired.set(true);
    throw new Error('Google Drive authorization is required.');
  }

  handleUnauthorized(): void {
    this.clearToken();
    this.reconnectRequired.set(true);
    if (this.configService.getPersistenceProvider() === 'google-drive') {
      this.tokenClient?.requestAccessToken({ prompt: '' });
    }
  }

  clearSession(): void {
    const token = this.idToken();
    if (token && typeof google !== 'undefined' && google.accounts?.oauth2) {
      google.accounts.oauth2.revoke(token);
    }
    this.clearToken();
    if (this.configService.getPersistenceProvider() === 'gas') localStorage.removeItem(TOKEN_KEY);
  }

  logout(): void {
    this.clearSession();
    this.router.navigateByUrl('/catalog');
  }

  private clearToken(): void {
    this.idToken.set(null);
    this.currentUser.set(null);
    this.accessTokenExpiresAt = 0;
    this.permissionService.setRole('guest');
  }

  private handleCredentialResponse(token: string): void {
    const user = this.decodeUserFromToken(token);
    if (!user || this.isIdTokenExpired(token)) {
      this.clearSession();
      return;
    }
    localStorage.setItem(TOKEN_KEY, token);
    this.idToken.set(token);
    this.currentUser.set(user);
    this.permissionService.setRole('admin');
    void this.router.navigateByUrl('/catalog');
  }

  private getStoredIdToken(): string | null {
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token || this.isIdTokenExpired(token)) {
        localStorage.removeItem(TOKEN_KEY);
        return null;
      }
      return token;
    } catch {
      return null;
    }
  }

  private isIdTokenExpired(token: string): boolean {
    try {
      const payload = JSON.parse(this.decodeJwtPayload(token));
      return typeof payload.exp !== 'number' || payload.exp <= Date.now() / 1000;
    } catch {
      return true;
    }
  }

  private decodeUserFromToken(token: string | null): UserProfile | null {
    if (!token) return null;
    try {
      const payload = JSON.parse(this.decodeJwtPayload(token));
      return { name: payload.name, email: payload.email, picture: payload.picture };
    } catch {
      return null;
    }
  }

  private decodeJwtPayload(token: string): string {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return decodeURIComponent(atob(payload).split('')
      .map(char => `%${(`00${char.charCodeAt(0).toString(16)}`).slice(-2)}`)
      .join(''));
  }

  private async handleTokenResponse(response: GoogleTokenResponse): Promise<void> {
    if (!response.access_token) {
      this.authError.set(response.error || 'Google authorization did not return an access token.');
      return;
    }
    this.idToken.set(response.access_token);
    this.accessTokenExpiresAt = Date.now() + (response.expires_in ?? 3600) * 1000;
    this.reconnectRequired.set(false);
    this.authError.set(null);
    this.permissionService.setRole('admin');

    try {
      const profileResponse = await fetch(
        'https://www.googleapis.com/drive/v3/about?fields=user(displayName%2CemailAddress%2CphotoLink)',
        { headers: { Authorization: `Bearer ${response.access_token}` } },
      );
      if (profileResponse.ok) {
        const profile = await profileResponse.json() as GoogleDriveAbout;
        this.currentUser.set({
          name: profile.user?.displayName ?? profile.user?.emailAddress ?? 'Google Drive',
          email: profile.user?.emailAddress ?? '',
          picture: profile.user?.photoLink ?? '',
        });
      }
    } catch (error) {
      console.warn('Failed to load Google Drive profile:', error);
      this.currentUser.set({ name: 'Google Drive', email: '', picture: '' });
    }
    await this.router.navigateByUrl('/catalog');
  }
}
