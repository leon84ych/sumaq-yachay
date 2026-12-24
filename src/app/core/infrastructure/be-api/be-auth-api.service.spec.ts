// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BeAuthApiService } from './be-auth-api.service';

describe('BeAuthApiService', () => {
  let service: BeAuthApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BeAuthApiService);
    http = TestBed.inject(HttpTestingController);
    document.cookie = 'XSRF-TOKEN=csrf-token';
  });

  afterEach(() => {
    http.verify();
    document.cookie = 'XSRF-TOKEN=; Max-Age=0';
  });

  it('requests the current backend user with credentials', async () => {
    const requestPromise = service.currentUser();
    const request = http.expectOne('http://localhost:8080/api/auth/me');
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({
      id: 'user-1',
      provider: 'google',
      providerSubject: 'google-1',
      email: 'reader@example.com',
      name: 'Reader',
      pictureUrl: 'https://example.com/avatar.png',
      role: 'USER',
    });

    await expect(requestPromise).resolves.toMatchObject({ email: 'reader@example.com' });
  });

  it('logs out with credentials and the Spring CSRF header', async () => {
    const requestPromise = service.logout();
    const request = http.expectOne('http://localhost:8080/api/auth/logout');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    request.flush(null);

    await expect(requestPromise).resolves.toBeUndefined();
  });
});
