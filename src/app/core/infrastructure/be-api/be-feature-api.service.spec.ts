// @vitest-environment jsdom
import '@angular/compiler';

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BeAuthApiService } from './be-auth-api.service';
import { BeFeatureApiService } from './be-feature-api.service';

describe('BeFeatureApiService', () => {
  let api: BeFeatureApiService;
  let http: HttpTestingController;
  const auth = { clearSession: vi.fn(), refreshSession: vi.fn() };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: BeAuthApiService, useValue: auth },
      ],
    });
    auth.clearSession.mockClear();
    auth.refreshSession.mockClear();
    document.cookie = 'XSRF-TOKEN=feature-token';
    api = TestBed.inject(BeFeatureApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    document.cookie = 'XSRF-TOKEN=; Max-Age=0';
    TestBed.resetTestingModule();
  });

  it('sends authenticated writes with CSRF and unwraps the unified success envelope', async () => {
    const promise = api.request<{ id: string }>('PUT', '/api/v1/admin/profiles/id%2F1', {
      username: 'reader',
    });
    const request = http.expectOne('http://localhost:8080/api/v1/admin/profiles/id%2F1');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('feature-token');
    expect(request.request.body).toEqual({ username: 'reader' });
    request.flush({ status: 'success', data: { id: 'id/1' } });
    await expect(promise).resolves.toEqual({ id: 'id/1' });
  });

  it('accepts 204 for no-content writes and does not clear a valid session on 403', async () => {
    const promise = api.requestNoContent('DELETE', '/api/v1/admin/profiles/id/subscription');
    const request = http.expectOne('http://localhost:8080/api/v1/admin/profiles/id/subscription');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('feature-token');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await expect(promise).resolves.toBeUndefined();

    const forbidden = api.request('PUT', '/api/v1/admin/profiles/protected/ban');
    http
      .expectOne('http://localhost:8080/api/v1/admin/profiles/protected/ban')
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    await expect(forbidden).rejects.toBeDefined();
    expect(auth.clearSession).not.toHaveBeenCalled();
    expect(auth.refreshSession).not.toHaveBeenCalled();
  });

  it('clears session state on 401', async () => {
    const promise = api.request('GET', '/api/v1/admin/profiles');
    http
      .expectOne('http://localhost:8080/api/v1/admin/profiles')
      .flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: 'Unauthorized' });
    await expect(promise).rejects.toBeDefined();
    expect(auth.clearSession).toHaveBeenCalledOnce();
  });
});
