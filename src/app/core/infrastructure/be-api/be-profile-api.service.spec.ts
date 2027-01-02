// @vitest-environment jsdom
import '@angular/compiler';

import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BeAuthApiService } from './be-auth-api.service';
import { BeProfileApiService } from './be-profile-api.service';

describe('BeProfileApiService', () => {
  let service: BeProfileApiService;
  let http: HttpTestingController;
  const auth = { clearSession: vi.fn() };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: BeAuthApiService, useValue: auth },
      ],
    });
    auth.clearSession.mockClear();
    service = TestBed.inject(BeProfileApiService);
    http = TestBed.inject(HttpTestingController);
    document.cookie = 'XSRF-TOKEN=csrf-token';
  });

  afterEach(() => {
    http.verify();
    document.cookie = 'XSRF-TOKEN=; Max-Age=0';
    TestBed.resetTestingModule();
  });

  it('loads the signed-in unified profile using credentials and the response envelope', async () => {
    const promise = service.getMe();
    const request = http.expectOne('http://localhost:8080/api/v1/profiles/me');
    expect(request.request.withCredentials).toBe(true);
    request.flush({
      status: 'success',
      data: {
        id: 'account-1',
        userId: 'account-1',
        username: null,
        bio: 'Hello',
        countryCode: 'PER',
        city: 'Lima',
        visibility: 'PUBLIC',
      },
    });
    await expect(promise).resolves.toMatchObject({
      id: 'account-1',
      userId: 'account-1',
      username: null,
      city: 'Lima',
    });
  });

  it('keeps the self-service username discovery response shape', async () => {
    const promise = service.searchProfiles('Reader._', 2, 20);
    const request = http.expectOne(
      (candidate) =>
        candidate.url === 'http://localhost:8080/api/v1/profiles' &&
        candidate.params.get('search') === 'Reader._' &&
        candidate.params.get('page') === '2' &&
        candidate.params.get('pageSize') === '20',
    );
    expect(request.request.withCredentials).toBe(true);
    request.flush({
      status: 'success',
      data: {
        rows: [{ username: 'reader._', userId: 'account-1' }],
        page: 2,
        pageSize: 20,
        totalItems: 21,
        totalPages: 2,
      },
    });
    await expect(promise).resolves.toMatchObject({ rows: [{ username: 'reader._' }], page: 2 });
  });

  it('encodes username lookups and keeps picture reads authenticated', async () => {
    const promise = service.getByUsername('reader/name');
    const request = http.expectOne(
      'http://localhost:8080/api/v1/profiles/by-username/reader%2Fname',
    );
    expect(request.request.withCredentials).toBe(true);
    request.flush({ status: 'success', data: { username: 'reader/name' } });
    await expect(promise).resolves.toEqual({ username: 'reader/name' });

    expect(service.getPictureUrlByUsername('reader/name')).toBe(
      'http://localhost:8080/api/v1/profiles/by-username/reader%2Fname/picture',
    );
  });

  it('updates self profile fields with credentials and CSRF without social properties', async () => {
    const promise = service.updateMe({
      bio: 'Links: https://example.test/me',
      profession: null,
      birthDate: '2000-02-29',
      showAge: true,
      countryCode: 'PER',
      city: 'Lima',
      visibility: 'PRIVATE',
    });
    const request = http.expectOne('http://localhost:8080/api/v1/profiles/me');
    expect(request.request.method).toBe('PUT');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    expect(request.request.body).toEqual({
      bio: 'Links: https://example.test/me',
      profession: null,
      birthDate: '2000-02-29',
      showAge: true,
      countryCode: 'PER',
      city: 'Lima',
      visibility: 'PRIVATE',
    });
    request.flush({
      status: 'success',
      data: { id: 'account-1', userId: 'account-1', visibility: 'PRIVATE' },
    });
    await expect(promise).resolves.toMatchObject({
      id: 'account-1',
      userId: 'account-1',
      visibility: 'PRIVATE',
    });
  });

  it('supports dedicated username and visibility updates through CSRF-protected PATCH requests', async () => {
    const usernamePromise = service.updateUsername('reader_1');
    const usernameRequest = http.expectOne('http://localhost:8080/api/v1/profiles/me/username');
    expect(usernameRequest.request.method).toBe('PATCH');
    expect(usernameRequest.request.withCredentials).toBe(true);
    expect(usernameRequest.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    expect(usernameRequest.request.body).toEqual({ username: 'reader_1' });
    usernameRequest.flush({ status: 'success', data: { id: 'account-1', userId: 'account-1' } });
    await expect(usernamePromise).resolves.toMatchObject({ userId: 'account-1' });

    const visibilityPromise = service.updateVisibility('PRIVATE');
    const visibilityRequest = http.expectOne('http://localhost:8080/api/v1/profiles/me/visibility');
    expect(visibilityRequest.request.method).toBe('PATCH');
    expect(visibilityRequest.request.body).toEqual({ visibility: 'PRIVATE' });
    visibilityRequest.flush({ status: 'success', data: { id: 'account-1', userId: 'account-1' } });
    await expect(visibilityPromise).resolves.toMatchObject({ userId: 'account-1' });
  });

  it('checks username availability using an encoded query and credentials', async () => {
    const promise = service.usernameAvailability('reader._');
    const request = http.expectOne(
      (candidate) =>
        candidate.url === 'http://localhost:8080/api/v1/profiles/username-availability' &&
        candidate.params.get('username') === 'reader._',
    );
    expect(request.request.withCredentials).toBe(true);
    request.flush({ status: 'success', data: { available: true, username: 'reader._' } });
    await expect(promise).resolves.toEqual({ available: true, username: 'reader._' });
  });

  it('uploads a picture with multipart file and CSRF protection', async () => {
    const file = new File(['image'], 'avatar.png', { type: 'image/png' });
    const promise = service.uploadPicture(file);
    const request = http.expectOne('http://localhost:8080/api/v1/profiles/me/picture');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect((request.request.body as FormData).get('file')).toMatchObject({ name: 'avatar.png' });
    request.flush({
      status: 'success',
      data: { id: 'account-1', userId: 'account-1', profilePictureUrl: '/picture' },
    });
    await expect(promise).resolves.toMatchObject({ profilePictureUrl: '/picture' });
  });

  it('accepts 204 when removing a picture and clears session state after 401', async () => {
    const removePromise = service.removePicture();
    const removeRequest = http.expectOne('http://localhost:8080/api/v1/profiles/me/picture');
    expect(removeRequest.request.method).toBe('DELETE');
    expect(removeRequest.request.withCredentials).toBe(true);
    expect(removeRequest.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    removeRequest.flush(null, { status: 204, statusText: 'No Content' });
    await expect(removePromise).resolves.toBeNull();

    const expiredPromise = service.getMe();
    http
      .expectOne('http://localhost:8080/api/v1/profiles/me')
      .flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: 'Unauthorized' });
    await expect(expiredPromise).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.clearSession).toHaveBeenCalledOnce();
  });
});
