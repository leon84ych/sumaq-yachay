import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PermissionService } from '../../../core/services/permission/permission.service';
import { environment } from '../../../../environments/environment';
import { LocalDBService } from '../../../shared/local-db/local-db.service';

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

const GOOGLE_SCOPES = 'https://www.googleapis.com/auth/drive.file';
const GOOGLE_SESSION_KEY = 'sumaq_yachay_google_session';
const GOOGLE_ACCOUNT_KEY = 'sumaq_yachay_google_account';

@Injectable({ providedIn: 'root' })
export class GoogleAuthService {
  private readonly router = inject(Router);
  private readonly permissionService = inject(PermissionService);
  private readonly localDB = inject(LocalDBService);
  private tokenClient: GoogleTokenClient | null = null;
  private accessTokenExpiresAt = 0;
  private requestMode: 'interactive' | 'restore' | null = null;
  private restorationAttempted = false;

  // Keep idToken as the public compatibility name; it now contains an in-memory OAuth access token.
  readonly idToken = signal<string | null>(null);
  readonly currentUser = signal<UserProfile | null>(null);
  readonly reconnectRequired = signal(false);
  readonly authError = signal<string | null>(null);

  initializeGoogleIdentity(_ignoredClientId?: string): void {
    if (this.tokenClient || !environment.googleClientId) return;
    if (typeof google === 'undefined' || !google.accounts?.oauth2) return;

    this.tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: environment.googleClientId,
      scope: GOOGLE_SCOPES,
      callback: (response) => void this.handleTokenResponse(response),
      error_callback: (error) => {
        if (this.requestMode === 'restore') {
          localStorage.removeItem(GOOGLE_SESSION_KEY);
          localStorage.removeItem(GOOGLE_ACCOUNT_KEY);
          this.reconnectRequired.set(true);
          void this.localDB.clearAllTables();
        }
        this.requestMode = null;
        console.error('Google OAuth request failed:', error);
        this.authError.set('Google authorization failed.');
      },
    });
  }

  signIn(): void {
    this.initializeGoogleIdentity();
    if (!this.tokenClient) {
      this.authError.set('Google Identity Services is not ready.');
      return;
    }
    this.authError.set(null);
    this.requestMode = 'interactive';
    this.tokenClient.requestAccessToken({
      prompt: this.reconnectRequired() ? '' : 'consent',
    });
  }

  restoreSession(): void {
    if (
      this.restorationAttempted ||
      this.isSignedIn() ||
      localStorage.getItem(GOOGLE_SESSION_KEY) !== 'true'
    ) {
      return;
    }
    this.restorationAttempted = true;
    this.initializeGoogleIdentity();
    if (!this.tokenClient) {
      this.restorationAttempted = false;
      return;
    }
    this.requestMode = 'restore';
    this.tokenClient.requestAccessToken({ prompt: '' });
  }

  isSignedIn(): boolean {
    return Boolean(this.idToken() && this.accessTokenExpiresAt > Date.now());
  }

  async getAccessToken(): Promise<string> {
    const token = this.idToken();
    if (token && this.accessTokenExpiresAt > Date.now() + 15_000) return token;
    this.reconnectRequired.set(true);
    throw new Error('Google Drive authorization is required.');
  }

  handleUnauthorized(): void {
    this.clearToken(false);
    this.reconnectRequired.set(true);
    this.requestMode = 'interactive';
    this.tokenClient?.requestAccessToken({ prompt: '' });
  }

  async clearSession(): Promise<void> {
    const token = this.idToken();
    if (token && typeof google !== 'undefined' && google.accounts?.oauth2) {
      google.accounts.oauth2.revoke(token);
    }
    this.clearToken();
    await this.localDB.clearAllTables();
  }

  async logout(): Promise<void> {
    await this.clearSession();
    await this.router.navigateByUrl('/catalog');
  }

  private clearToken(removeSessionMarker = true): void {
    this.idToken.set(null);
    this.currentUser.set(null);
    this.accessTokenExpiresAt = 0;
    this.permissionService.setRole('guest');
    if (removeSessionMarker) localStorage.removeItem(GOOGLE_SESSION_KEY);
    if (removeSessionMarker) localStorage.removeItem(GOOGLE_ACCOUNT_KEY);
  }

  private async handleTokenResponse(response: GoogleTokenResponse): Promise<void> {
    if (!response.access_token) {
      if (this.requestMode === 'restore') {
        localStorage.removeItem(GOOGLE_SESSION_KEY);
        localStorage.removeItem(GOOGLE_ACCOUNT_KEY);
        void this.localDB.clearAllTables();
      }
      this.authError.set(response.error || 'Google authorization did not return an access token.');
      this.requestMode = null;
      return;
    }
    try {
      const profileResponse = await fetch(
        'https://www.googleapis.com/drive/v3/about?fields=user(displayName%2CemailAddress%2CphotoLink)',
        { headers: { Authorization: `Bearer ${response.access_token}` } },
      );
      if (profileResponse.ok) {
        const profile = (await profileResponse.json()) as GoogleDriveAbout;
        const user = {
          name: profile.user?.displayName ?? profile.user?.emailAddress ?? 'Google Drive',
          email: profile.user?.emailAddress ?? '',
          picture: profile.user?.photoLink ?? '',
        };
        const normalizedEmail = user.email.trim().toLowerCase();
        if (!normalizedEmail) {
          await this.rejectTokenResponse(
            response.access_token,
            'Google authorization did not provide a verified account identifier.',
          );
          return;
        }
        const previousAccount = localStorage.getItem(GOOGLE_ACCOUNT_KEY);
        if (!previousAccount || previousAccount.toLowerCase() !== normalizedEmail) {
          await this.localDB.clearAllTables();
        }
        localStorage.setItem(GOOGLE_ACCOUNT_KEY, normalizedEmail);
        this.currentUser.set(user);
      } else {
        await this.rejectTokenResponse(
          response.access_token,
          'Google could not validate the authorized account.',
        );
        return;
      }
    } catch (error) {
      console.warn('Failed to load Google Drive profile:', error);
      await this.rejectTokenResponse(
        response.access_token,
        'Google could not validate the authorized account.',
      );
      return;
    }
    this.idToken.set(response.access_token);
    this.accessTokenExpiresAt = Date.now() + (response.expires_in ?? 3600) * 1000;
    localStorage.setItem(GOOGLE_SESSION_KEY, 'true');
    this.reconnectRequired.set(false);
    this.authError.set(null);
    this.permissionService.setRole('admin');
    if (this.requestMode === 'interactive') {
      await this.router.navigateByUrl('/catalog');
    }
    this.requestMode = null;
  }

  private async rejectTokenResponse(token: string, message: string): Promise<void> {
    if (typeof google !== 'undefined' && google.accounts?.oauth2) {
      google.accounts.oauth2.revoke(token);
    }
    this.clearToken();
    this.reconnectRequired.set(true);
    this.authError.set(message);
    this.requestMode = null;
    await this.localDB.clearAllTables();
  }
}
