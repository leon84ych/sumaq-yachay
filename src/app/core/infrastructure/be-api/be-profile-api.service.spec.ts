// @vitest-environment jsdom
import '@angular/compiler';

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BeProfileApiService } from './be-profile-api.service';

describe('BeProfileApiService', () => {
  let service: BeProfileApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BeProfileApiService);
    http = TestBed.inject(HttpTestingController);
    document.cookie = 'XSRF-TOKEN=csrf-token';
  });

  afterEach(() => {
    http.verify();
    document.cookie = 'XSRF-TOKEN=; Max-Age=0';
    TestBed.resetTestingModule();
  });

  it('gets the signed-in profile with credentials', async () => {
    const promise = service.getMe();
    const request = http.expectOne('http://localhost:8080/api/v1/profiles/me');
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({
      data: {
        username: 'reader',
        bio: 'Hello',
        countryCode: 'PER',
        city: 'Lima',
        visibility: 'PUBLIC',
        socialAccounts: {
          instagram: 'reader.ig',
          facebook: 'reader.fb',
          x: 'reader_x',
          threads: 'reader.threads',
        },
      },
    });
    await expect(promise).resolves.toMatchObject({
      username: 'reader',
      city: 'Lima',
      socialAccounts: {
        instagram: 'reader.ig',
        facebook: 'reader.fb',
        x: 'reader_x',
        threads: 'reader.threads',
      },
    });
  });

  it('searches with literal username characters and pagination', async () => {
    const promise = service.searchProfiles('Reader._', 2, 20);
    const request = http.expectOne((candidate) =>
      candidate.url === 'http://localhost:8080/api/v1/profiles' &&
      candidate.params.get('search') === 'Reader._' &&
      candidate.params.get('page') === '2' &&
      candidate.params.get('pageSize') === '20',
    );
    expect(request.request.withCredentials).toBe(true);
    request.flush({ data: {
      rows: [{ username: 'reader._', countryCode: 'PER' }],
      page: 2, pageSize: 20, totalItems: 21, totalPages: 2,
    } });
    await expect(promise).resolves.toMatchObject({ rows: [{ username: 'reader._' }], page: 2 });
  });

  it('looks up a username and its discoverable picture URL', async () => {
    const promise = service.getByUsername('reader.name');
    const request = http.expectOne('http://localhost:8080/api/v1/profiles/by-username/reader.name');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ data: { username: 'reader.name' } });
    await expect(promise).resolves.toEqual({ username: 'reader.name' });
    expect(service.getPictureUrlByUsername('reader.name'))
      .toBe('http://localhost:8080/api/v1/profiles/by-username/reader.name/picture');
  });

  it('replaces profile fields with CSRF protection', async () => {
    const promise = service.updateMe({
      username: 'reader',
      bio: '',
      profession: 'Engineer',
      birthDate: '2000-02-29',
      showAge: true,
      instagramUsername: 'reader.ig',
      facebookUsername: 'reader.fb',
      xUsername: 'reader_x',
      threadsUsername: 'reader.threads',
      countryCode: null,
      city: '',
      visibility: 'PRIVATE',
    });
    const request = http.expectOne('http://localhost:8080/api/v1/profiles/me');
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    expect(request.request.body).toMatchObject({
      countryCode: null, city: '', visibility: 'PRIVATE',
      profession: 'Engineer', birthDate: '2000-02-29', showAge: true,
      instagramUsername: 'reader.ig', facebookUsername: 'reader.fb',
      xUsername: 'reader_x', threadsUsername: 'reader.threads',
    });
    request.flush({
      data: {
        username: 'reader',
        visibility: 'PRIVATE',
        socialAccounts: {
          instagram: 'reader.ig', facebook: 'reader.fb', x: 'reader_x', threads: 'reader.threads',
        },
      },
    });
    await expect(promise).resolves.toMatchObject({
      visibility: 'PRIVATE',
      socialAccounts: { threads: 'reader.threads' },
    });
  });

  it('checks username availability', async () => {
    const promise = service.usernameAvailability('reader_1');
    const request = http.expectOne(
      (candidate) =>
        candidate.url === 'http://localhost:8080/api/v1/profiles/username-availability' &&
        candidate.params.get('username') === 'reader_1',
    );
    expect(request.request.withCredentials).toBe(true);
    request.flush({ data: { available: true, username: 'reader_1' } });
    await expect(promise).resolves.toEqual({ available: true, username: 'reader_1' });
  });

  it('uploads the picture multipart field named file', async () => {
    const file = new File(['image'], 'avatar.png', { type: 'image/png' });
    const promise = service.uploadPicture(file);
    const request = http.expectOne('http://localhost:8080/api/v1/profiles/me/picture');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    expect(request.request.body).toBeInstanceOf(FormData);
    const uploaded = (request.request.body as FormData).get('file');
    expect(uploaded).toBeInstanceOf(File);
    expect((uploaded as File).name).toBe('avatar.png');
    request.flush({ data: { username: 'reader', profilePictureUrl: '/picture' } });
    await expect(promise).resolves.toMatchObject({ profilePictureUrl: '/picture' });
  });
});
