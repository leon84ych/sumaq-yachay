// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleAuthService } from './google-auth-service';

describe('GoogleAuthService GIS OAuth', () => {
  let callback: ((response: { access_token?: string; expires_in?: number }) => void) | undefined;
  let requestAccessToken: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    callback = undefined;
    requestAccessToken = vi.fn();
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
});
