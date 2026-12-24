// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleAuthService } from './google-auth-service';
import { LocalDBService } from '../../../shared/local-db/local-db.service';
import { BeAuthApiService } from '../../../core/infrastructure/be-api/be-auth-api.service';
import { ConfigService } from '../../../core/services/config/config.service';

describe('GoogleAuthService GIS OAuth', () => {
  let callback: ((response: { access_token?: string; expires_in?: number }) => void) | undefined;
  let requestAccessToken: ReturnType<typeof vi.fn>;
  let clearAllTables: ReturnType<typeof vi.fn>;
  let sampleMode: boolean;
  let setLocalSampleDataEnabled: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    callback = undefined;
    requestAccessToken = vi.fn();
    clearAllTables = vi.fn().mockResolvedValue(undefined);
    sampleMode = false;
    setLocalSampleDataEnabled = vi.fn((enabled: boolean) => {
      sampleMode = enabled;
    });
    vi.stubGlobal('google', {
      accounts: {
        oauth2: {
          initTokenClient: vi.fn((config: { callback: typeof callback }) => {
            callback = config.callback;
            return { requestAccessToken };
          }),
          revoke: vi.fn(),
        },
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            user: {
              displayName: 'Reader',
              emailAddress: 'reader@example.com',
              photoLink: 'https://example.com/avatar.png',
            },
          }),
          { status: 200 },
        ),
      ),
    );
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigateByUrl: vi.fn().mockResolvedValue(true) } },
        { provide: LocalDBService, useValue: { clearAllTables } },
        {
          provide: ConfigService,
          useValue: {
            isLocalSampleDataEnabled: () => sampleMode,
            setLocalSampleDataEnabled,
          },
        },
        {
          provide: BeAuthApiService,
          useValue: {
            enabled: false,
            signIn: vi.fn(),
            currentUser: vi.fn(),
            logout: vi.fn(),
          },
        },
      ],
    });
  });

  it('keeps the access token in memory and never persists it in localStorage', async () => {
    localStorage.clear();
    const service = TestBed.inject(GoogleAuthService);
    service.initializeGoogleIdentity();
    service.signIn();

    expect(requestAccessToken).toHaveBeenCalledOnce();
    callback?.({ access_token: 'memory-token', expires_in: 3600 });
    await vi.waitFor(() => expect(service.isSignedIn()).toBe(true));

    expect(service.idToken()).toBe('memory-token');
    expect(localStorage.getItem('sumaq_yachay_google_session')).toBe('true');
    expect(localStorage.getItem('access_token')).toBeNull();
    await vi.waitFor(() => expect(service.currentUser()).not.toBeNull());
    expect(service.currentUser()).toMatchObject({ email: 'reader@example.com' });
  });

  it('clears an expired/unauthorized token and requests a clean reconnect', () => {
    const service = TestBed.inject(GoogleAuthService);
    service.initializeGoogleIdentity();
    service.signIn();
    callback?.({ access_token: 'expired-token', expires_in: 3600 });
    service.handleUnauthorized();

    expect(service.idToken()).toBeNull();
    expect(service.currentUser()).toBeNull();
    expect(service.reconnectRequired()).toBe(true);
    expect(requestAccessToken).toHaveBeenCalledTimes(2);
  });

  it('restores a prior session with a silent token request after refresh', async () => {
    localStorage.setItem('sumaq_yachay_google_session', 'true');
    const service = TestBed.inject(GoogleAuthService);
    service.restoreSession();

    expect(requestAccessToken).toHaveBeenCalledWith({ prompt: '' });
    callback?.({ access_token: 'restored-token', expires_in: 3600 });
    await vi.waitFor(() => expect(service.isSignedIn()).toBe(true));
    expect(service.idToken()).toBe('restored-token');
    expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
  });

  it('clears local data when logging out', async () => {
    const service = TestBed.inject(GoogleAuthService);

    await service.logout();

    expect(clearAllTables).toHaveBeenCalledOnce();
    expect(localStorage.getItem('sumaq_yachay_google_session')).toBeNull();
    expect(localStorage.getItem('sumaq_yachay_google_account')).toBeNull();
  });

  it('clears local data when a different Google account signs in', async () => {
    localStorage.setItem('sumaq_yachay_google_account', 'previous@example.com');
    const service = TestBed.inject(GoogleAuthService);
    service.signIn();

    callback?.({ access_token: 'new-account-token', expires_in: 3600 });
    await vi.waitFor(() =>
      expect(service.currentUser()).toMatchObject({ email: 'reader@example.com' }),
    );

    expect(clearAllTables).toHaveBeenCalledOnce();
  });

  it('clears unowned legacy data on the first validated sign-in', async () => {
    const service = TestBed.inject(GoogleAuthService);
    service.signIn();

    callback?.({ access_token: 'validated-token', expires_in: 3600 });
    await vi.waitFor(() => expect(service.isSignedIn()).toBe(true));

    expect(clearAllTables).toHaveBeenCalledOnce();
  });

  it('does not publish a token when the profile cannot identify the account', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { displayName: 'Reader' } }), { status: 200 }),
    );
    const service = TestBed.inject(GoogleAuthService);
    service.signIn();

    callback?.({ access_token: 'unverified-token', expires_in: 3600 });
    await vi.waitFor(() => expect(service.authError()).toContain('verified account identifier'));

    expect(service.idToken()).toBeNull();
    expect(service.isSignedIn()).toBe(false);
    expect(service.reconnectRequired()).toBe(true);
    expect(clearAllTables).toHaveBeenCalledOnce();
  });

  it('uses backend session login when the backend API is configured', async () => {
    const backend = {
      enabled: true,
      signIn: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
      currentUser: vi.fn().mockResolvedValue({
        id: 'user-1',
        provider: 'google',
        providerSubject: 'google-1',
        email: 'reader@example.com',
        name: 'Reader',
        pictureUrl: 'https://example.com/avatar.png',
        role: 'USER',
      }),
    };
    TestBed.overrideProvider(BeAuthApiService, { useValue: backend });
    const service = TestBed.inject(GoogleAuthService);

    service.signIn();
    expect(backend.signIn).toHaveBeenCalledOnce();

    service.restoreSession();
    await vi.waitFor(() =>
      expect(service.currentUser()).toMatchObject({
        email: 'reader@example.com',
      }),
    );
    expect(service.isSignedIn()).toBe(true);
    expect(service.idToken()).toBeNull();
    expect(requestAccessToken).not.toHaveBeenCalled();
  });

  it('removes loaded sample data after a backend session is restored', async () => {
    sampleMode = true;
    localStorage.setItem('sumaq_yachay_google_account', 'reader@example.com');
    TestBed.overrideProvider(BeAuthApiService, {
      useValue: {
        enabled: true,
        signIn: vi.fn(),
        logout: vi.fn(),
        currentUser: vi.fn().mockResolvedValue({
          id: 'user-1',
          provider: 'google',
          providerSubject: 'google-1',
          email: 'reader@example.com',
          name: 'Reader',
          pictureUrl: '',
          role: 'USER',
        }),
      },
    });
    const service = TestBed.inject(GoogleAuthService);

    service.restoreSession();
    await vi.waitFor(() => expect(service.currentUser()).not.toBeNull());

    expect(clearAllTables).toHaveBeenCalledOnce();
    expect(setLocalSampleDataEnabled).toHaveBeenCalledWith(false);
  });
});
