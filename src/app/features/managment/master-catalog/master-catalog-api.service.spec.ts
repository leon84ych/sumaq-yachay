// @vitest-environment jsdom
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BeAuthApiService } from '../../../core/infrastructure/be-api/be-auth-api.service';
import { errorInterceptor } from '../../../error/error.intereptor';
import { AdminProfilesApiService } from '../admin-profiles/admin-profiles-api.service';
import { MasterCatalogApiService } from './master-catalog-api.service';

describe('backend feature APIs', () => {
  let http: HttpTestingController;
  let master: MasterCatalogApiService;
  let admin: AdminProfilesApiService;
  let auth: BeAuthApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    master = TestBed.inject(MasterCatalogApiService);
    admin = TestBed.inject(AdminProfilesApiService);
    auth = TestBed.inject(BeAuthApiService);
    document.cookie = 'XSRF-TOKEN=test-token';
  });

  afterEach(() => {
    http.verify();
    document.cookie = 'XSRF-TOKEN=; Max-Age=0';
    TestBed.resetTestingModule();
  });

  it('sends non-empty filters including review status and can be cancelled', async () => {
    const next = vi.fn();
    const subscription = master
      .list({
        page: 2,
        pageSize: 25,
        filters: { search: 'C++ & more', name: ' ', year: '2000', approved: 'false' },
      })
      .subscribe(next);
    const request = http.expectOne((req) => req.url.endsWith('/api/v1/master-catalog'));
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.params.keys()).toEqual([
      'page',
      'pageSize',
      'search',
      'year',
      'approved',
    ]);
    expect(request.request.params.get('approved')).toBe('false');
    expect(request.request.urlWithParams).toContain('search=C%2B%2B%20%26%20more');
    request.flush({ status: 'success', data: { rows: [], page: 2 } });
    expect(next).toHaveBeenCalledWith({ rows: [], page: 2 });
    subscription.unsubscribe();

    master.list({ page: 1, pageSize: 50, filters: {} }).subscribe().unsubscribe();
    expect(http.expectOne((req) => req.url.endsWith('/api/v1/master-catalog')).cancelled).toBe(
      true,
    );
  });

  it('approves and removes approval with CSRF and no body', async () => {
    for (const [call, method] of [
      [() => master.approve('shared'), 'PUT'],
      [() => master.removeApproval('shared'), 'DELETE'],
    ] as const) {
      const result = call();
      const request = http.expectOne('http://localhost:8080/api/v1/master-catalog/shared/approval');
      expect(request.request.method).toBe(method);
      expect(request.request.body).toBeNull();
      expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('test-token');
      request.flush({ status: 'success', data: { id: 'shared' } });
      await expect(result).resolves.toMatchObject({ id: 'shared' });
    }
  });

  it('looks up ISBN and copies a book with no body and CSRF', async () => {
    const lookup = master.byIsbn('9780306406157');
    const get = http.expectOne('http://localhost:8080/api/v1/master-catalog/isbn/9780306406157');
    expect(get.request.withCredentials).toBe(true);
    get.flush({ status: 'success', data: { id: 'shared', isbn: '9780306406157' } });
    await expect(lookup).resolves.toMatchObject({ isbn: '9780306406157' });

    const copy = master.copy('shared');
    const post = http.expectOne(
      'http://localhost:8080/api/v1/master-catalog/shared/add-to-catalog',
    );
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toBeNull();
    expect(post.request.withCredentials).toBe(true);
    expect(post.request.headers.get('X-XSRF-TOKEN')).toBe('test-token');
    post.flush(
      { status: 'success', data: { id: 'personal', row: 5 } },
      { status: 201, statusText: 'Created' },
    );
    await expect(copy).resolves.toMatchObject({ id: 'personal', row: 5 });
  });

  it('creates shared metadata and patches only supplied fields with CSRF', async () => {
    const payload = {
      isbn: '0306406152',
      name: 'Book',
      author: 'Writer',
      language: 'English',
      pages: 0,
    };
    const create = master.create(payload);
    const post = http.expectOne('http://localhost:8080/api/v1/master-catalog');
    expect(post.request.body).toEqual(payload);
    expect(post.request.headers.get('X-XSRF-TOKEN')).toBe('test-token');
    post.flush({ status: 'success', data: { id: 'shared', isbn: '9780306406157' } });
    await expect(create).resolves.toMatchObject({ isbn: '9780306406157' });

    const update = master.update('shared', { subtitle: null, pages: 250 });
    const patch = http.expectOne('http://localhost:8080/api/v1/master-catalog/shared');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.withCredentials).toBe(true);
    expect(patch.request.headers.get('X-XSRF-TOKEN')).toBe('test-token');
    expect(patch.request.body).toEqual({ subtitle: null, pages: 250 });
    patch.flush({ status: 'success', data: { id: 'shared', pages: 250 } });
    await expect(update).resolves.toMatchObject({ pages: 250 });
  });

  it('lists, views, grants and revokes librarian roles using the specified endpoints', async () => {
    const page = admin.list(2, 50);
    const list = http.expectOne('http://localhost:8080/api/v1/admin/profiles?page=2&pageSize=50');
    expect(list.request.withCredentials).toBe(true);
    list.flush({ status: 'success', data: { rows: [], page: 2 } });
    await page;

    const view = admin.get('user-1');
    http
      .expectOne('http://localhost:8080/api/v1/admin/profiles/user-1')
      .flush({ status: 'success', data: { id: 'user-1', role: 'USER' } });
    await view;
    for (const grant of [true, false]) {
      const requestPromise = admin.setLibrarian('user-1', grant);
      const request = http.expectOne(
        'http://localhost:8080/api/v1/admin/profiles/user-1/librarian',
      );
      expect(request.request.method).toBe(grant ? 'PUT' : 'DELETE');
      expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('test-token');
      expect(request.request.withCredentials).toBe(true);
      request.flush({
        status: 'success',
        data: { id: 'user-1', role: grant ? 'LIBRARIAN' : 'USER' },
      });
      await requestPromise;
    }
  });

  it('clears the backend session and preserves a 401 from an expired session', async () => {
    const refresh = auth.refreshSession();
    http
      .expectOne('http://localhost:8080/api/auth/me')
      .flush({ id: 'user-1', role: 'USER', email: 'reader@example.test' });
    await refresh;
    expect(auth.session()?.id).toBe('user-1');
    const copy = master.copy('shared');
    http
      .expectOne('http://localhost:8080/api/v1/master-catalog/shared/add-to-catalog')
      .flush({ message: 'Expired' }, { status: 401, statusText: 'Unauthorized' });
    await expect(copy).rejects.toMatchObject({ status: 401 });
    expect(auth.session()).toBeNull();
  });
});
