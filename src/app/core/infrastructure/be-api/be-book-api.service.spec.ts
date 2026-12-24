// @vitest-environment jsdom

import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BeBookApiService } from './be-book-api.service';

describe('BeBookApiService', () => {
  let service: BeBookApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BeBookApiService);
    http = TestBed.inject(HttpTestingController);
    document.cookie = 'XSRF-TOKEN=csrf-token';
  });

  afterEach(() => {
    http.verify();
    document.cookie = 'XSRF-TOKEN=; Max-Age=0';
  });

  it('loads and maps backend catalog pagination', async () => {
    const promise = service.getBooks(2, 20);
    const request = http.expectOne('http://localhost:8080/api/v1/catalog?page=2&pageSize=20');
    expect(request.request.withCredentials).toBe(true);
    request.flush({
      data: {
        rows: [
          {
            id: 'book-1',
            rowNumber: 7,
            name: 'Book',
            author: 'Author',
            secondaryLanguage: 'Spanish',
            currentPage: 10,
            pageCount: 200,
            entryCount: 4,
            studying: true,
          },
        ],
        page: 2,
        pageSize: 20,
        totalItems: 21,
        totalPages: 2,
      },
    });

    await expect(promise).resolves.toMatchObject({
      data: {
        page: 2,
        pageSize: 20,
        totalRows: 21,
        totalPages: 2,
        rows: [
          {
            id: 'book-1',
            row: 7,
            language2: 'Spanish',
            page: 10,
            pages: 200,
            count: 4,
            syncStatus: 'synced',
          },
        ],
      },
    });
  });

  it('creates catalog entries with credentials and CSRF', async () => {
    const promise = service.saveBook('book-1', 0, {
      id: 'book-1',
      name: 'Book',
      thema: '{"v":"1.7","m":"FBA"}',
    });
    const request = http.expectOne('http://localhost:8080/api/v1/catalog');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    expect(request.request.body).toMatchObject({
      id: 'book-1',
      thema: { v: '1.7', m: 'FBA' },
    });
    request.flush({ id: 'book-1', row: 1, name: 'Book', author: '', studying: true });

    await expect(promise).resolves.toMatchObject({ status: 'success', data: { id: 'book-1' } });
  });

  it('updates catalog entries by immutable ID', async () => {
    const promise = service.saveBook('book-1', 7, {
      id: 'book-1',
      name: 'Updated',
    });
    const request = http.expectOne('http://localhost:8080/api/v1/catalog/book-1');
    expect(request.request.method).toBe('PUT');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ id: 'book-1', row: 7, name: 'Updated', author: '', studying: true });

    await expect(promise).resolves.toMatchObject({ data: { id: 'book-1', row: 7 } });
  });
});
