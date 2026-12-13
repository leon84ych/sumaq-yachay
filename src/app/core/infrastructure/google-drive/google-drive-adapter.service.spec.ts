// @vitest-environment jsdom

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleAuthService } from '../../../features/authentication/services/google-auth-service';
import { GoogleApiClientService } from './google-api-client.service';
import { GoogleDriveBookApiService } from './google-book-api.service';
import { GoogleDriveBootstrapService } from './google-drive-bootstrap.service';
import { GoogleDriveDomainApiService } from './google-domain-api.service';

describe('Google Drive adapters', () => {
  const layout = {
    rootFolderId: 'root',
    booksFolderId: 'books',
    catalogSpreadsheetId: 'catalog',
    catalogSheetId: 1,
    metaSheetId: 0,
  };
  const catalogHeaders = [
    'id',
    'isbn',
    'thema_primary',
    'thema_secondary',
    'raw_categories',
    'schema_ver',
    'book_folder_id',
    'book_sheet_id',
    'name',
    'subtitle',
    'author',
    'publisher',
    'language',
    'language2',
    'year',
    'country',
    'description',
    'work_key',
    'cover_url',
    'source',
    'active',
    'page',
    'pages',
    'updatedAt',
    'count',
    'syncStatus',
  ];

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('creates or updates a book by id and writes the categorization columns', async () => {
    let catalogValues: unknown[][] = [catalogHeaders];
    let lastUpdate: unknown[][] | undefined;
    const api = {
      sheets: vi.fn(async (spreadsheetId: string, path: string, init?: RequestInit) => {
        if (path.includes('/values/') && init?.method === 'PUT') {
          const body = JSON.parse(String(init.body));
          lastUpdate = body.values;
          if (decodeURIComponent(path).includes('!1:1')) {
            catalogValues[0] = body.values[0];
          } else {
            catalogValues.push(...body.values);
          }
          return {};
        }
        if (path.includes('/values/')) return { values: catalogValues };
        return {};
      }),
      drive: vi.fn(),
    };
    const bootstrap = {
      ensureLayout: vi.fn().mockResolvedValue(layout),
      ensureBookStorage: vi.fn().mockResolvedValue({
        folderId: 'book-folder',
        spreadsheetId: 'book-sheet',
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: GoogleApiClientService, useValue: api },
        { provide: GoogleDriveBootstrapService, useValue: bootstrap },
      ],
    });
    const service = TestBed.inject(GoogleDriveBookApiService);

    const raw = {
      id: 'book-1',
      isbn: '123',
      subject: 'FBA',
      topic: 'Modern fiction',
      name: 'Book',
      subtitle: 'A subtitle',
      author: 'Author',
      publisher: 'Publisher',
      language: 'English',
      studying: true,
      page: 3,
      pages: 100,
      updatedAt: '2026-01-01T00:00:00.000Z',
      count: 0,
      syncStatus: 'pending',
      row: 0,
      rawCategories: ['Modern fiction', 'Literature'],
      workKey: '/works/OL1W',
      coverUrl: 'https://example.test/cover.jpg',
      thema: {
        version: '1.7',
        mainSubject: 'FBA',
        additionalSubjects: ['FBC'],
        qualifiers: [],
      },
    };
    await service.saveBook(raw.id, 0, raw);

    expect(bootstrap.ensureBookStorage).toHaveBeenCalledWith('book-1');
    expect(lastUpdate?.[0]).toEqual(
      expect.arrayContaining([
        'FBA',
        '["FBC"]',
        '["Modern fiction","Literature"]',
        '/works/OL1W',
        'https://example.test/cover.jpg',
        'book-folder',
        'book-sheet',
        'synced',
      ]),
    );
    expect(catalogValues).toHaveLength(2);
  });

  it('appends missing catalog headers without replacing existing columns', async () => {
    const existingHeaders = ['id', 'legacy_column', 'name'];
    let headerWrite: unknown[] | undefined;
    const api = {
      sheets: vi.fn(async (_spreadsheetId: string, path: string, init?: RequestInit) => {
        const decodedPath = decodeURIComponent(path);
        if (decodedPath.includes('!1:1') && init?.method === 'PUT') {
          headerWrite = JSON.parse(String(init.body)).values[0];
          return {};
        }
        if (decodedPath.includes('!1:1')) return { values: [existingHeaders] };
        if (path.includes('/values/')) return { values: [existingHeaders] };
        return {};
      }),
      drive: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: GoogleApiClientService, useValue: api },
        {
          provide: GoogleDriveBootstrapService,
          useValue: {
            ensureLayout: vi.fn().mockResolvedValue(layout),
            ensureBookStorage: vi.fn().mockResolvedValue({
              folderId: 'folder',
              spreadsheetId: 'sheet',
            }),
          },
        },
      ],
    });

    await TestBed.inject(GoogleDriveBookApiService).saveBook('book-1', 0, {
      id: 'book-1',
      name: 'Book',
      thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] },
    });

    expect(headerWrite?.slice(0, 3)).toEqual(existingHeaders);
    expect(headerWrite).toEqual(
      expect.arrayContaining([
        'thema_primary',
        'thema_secondary',
        'raw_categories',
        'schema_ver',
        'work_key',
        'cover_url',
      ]),
    );
  });

  it('writes synced status after successful domain create and update operations', async () => {
    const writes: unknown[][] = [];
    const rows = new Map<string, unknown[]>([['row-1', ['row-1', 'pending', 'book-1', 2, 'Old']]]);
    const headers = ['id', 'syncStatus', 'bookId', 'bookRow', 'term'];
    const api = {
      sheets: vi.fn(async (_spreadsheetId: string, path: string, init?: RequestInit) => {
        if (path.includes("'books'")) {
          return {
            values: [
              ['id', 'book_sheet_id'],
              ['book-1', 'sheet-1'],
              ['book-1', 'sheet-1'],
            ],
          };
        }
        if (path.includes(':append')) {
          writes.push(JSON.parse(String(init?.body)).values[0]);
          return {};
        }
        if (init?.method === 'PUT') {
          const values = JSON.parse(String(init.body)).values[0] as unknown[];
          if (values[0] !== 'id') writes.push(values);
          return {};
        }
        if (!path) {
          return {
            sheets: [{ properties: { title: 'CONCEPTS', sheetId: 3, index: 1 } }],
          };
        }
        if (path.includes('A%3AZ')) return { values: [headers, ...rows.values()] };
        if (path.includes("'CONCEPTS'!A1:")) return { values: [headers] };
        return {};
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: GoogleApiClientService, useValue: api },
        {
          provide: GoogleDriveBootstrapService,
          useValue: { ensureLayout: vi.fn().mockResolvedValue(layout) },
        },
        {
          provide: GoogleAuthService,
          useValue: {
            currentUser: signal({ email: 'reader@example.com', name: 'Reader', picture: '' }),
          },
        },
      ],
    });
    const service = TestBed.inject(GoogleDriveDomainApiService);

    await service.addDomainItem(2, 'book-1', 'CONCEPTS', {
      id: 'row-2',
      term: 'New',
      syncStatus: 'pending',
    });
    await service.updateDomainItem(2, 'book-1', 'CONCEPTS', {
      id: 'row-1',
      term: 'Updated',
      syncStatus: 'pending',
    });

    expect(writes).toHaveLength(2);
    expect(writes[0]).toContain('synced');
    expect(writes[1]).toContain('synced');
  });

  it('reads all book tabs with one batchGet call', async () => {
    const catalogRow = [
      'book-1',
      '',
      'FBA',
      '[]',
      '{"subject":"FBA","topic":""}',
      '1',
      'folder-1',
      'sheet-1',
      'Book',
      '',
      'Author',
      '',
      'English',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      true,
      0,
      100,
      '',
      0,
      'synced',
    ];
    const batchGet = vi.fn().mockResolvedValue({
      valueRanges: [
        {
          values: [
            ['schema_ver', 'bookId', 'bookFolderId', 'bookSheetId', 'createdAt', 'updatedAt'],
            ['1', 'book-1', 'folder-1', 'sheet-1', 'created', 'updated'],
          ],
        },
        { values: [['id'], ['node-1']] },
        { values: [['id']] },
      ],
    });
    const api = {
      sheets: vi.fn(async (spreadsheetId: string, path: string) => {
        if (spreadsheetId === 'catalog' && path.includes('/values/')) {
          return { values: [catalogHeaders, catalogRow] };
        }
        if (!path) {
          return {
            spreadsheetId,
            sheets: [
              { properties: { title: '_meta', sheetId: 0, index: 0 } },
              { properties: { title: 'INDEX', sheetId: 1, index: 1 } },
              { properties: { title: 'NOTES', sheetId: 2, index: 2 } },
            ],
          };
        }
        if (path.includes(':batchGet')) return batchGet();
        return {};
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: GoogleApiClientService, useValue: api },
        { provide: GoogleDriveBootstrapService, useValue: { ensureLayout: async () => layout } },
      ],
    });
    const service = TestBed.inject(GoogleDriveBookApiService);

    const response = await service.getBookInfo(2);

    expect(batchGet).toHaveBeenCalledOnce();
    expect(response.data.sheets).toEqual([
      { id: 'INDEX', index: 1, count: 1 },
      { id: 'NOTES', index: 2, count: 0 },
    ]);
  });

  it('creates a missing domain tab on first insert, then updates by id', async () => {
    const titles = ['_meta', 'INDEX'];
    const values = new Map<string, unknown[][]>();
    values.set('INDEX', [['id', 'parentId', 'name', 'tags']]);
    let appended = 0;
    const updates: string[] = [];
    const api = {
      sheets: vi.fn(async (_spreadsheetId: string, path: string, init?: RequestInit) => {
        if (path === '') {
          return {
            spreadsheetId: 'sheet-1',
            sheets: titles.map((title, sheetId) => ({
              properties: { title, sheetId, index: sheetId },
            })),
          };
        }
        if (path.includes('/values/') && path.includes(':append')) {
          appended++;
          const headers = values.get('CONCEPTS')?.[0] ?? ['id', 'term', 'tags'];
          values.set('CONCEPTS', [headers, ['concept-1', 'Term', '#tag']]);
          return {};
        }
        if (path.includes('/values/') && path.includes("'CONCEPTS'") && path.includes('A%3AZ')) {
          return { values: values.get('CONCEPTS') ?? [] };
        }
        if (path.includes('/values/') && path.includes("'CONCEPTS'") && path.includes('A%3AA')) {
          return { values: (values.get('CONCEPTS') ?? []).map((row) => [row[0]]) };
        }
        if (path === ':batchUpdate') {
          const request = JSON.parse(String(init?.body)).requests[0];
          if (request.addSheet) titles.push(request.addSheet.properties.title);
          return {};
        }
        if (path.includes('/values/')) {
          if (path.includes("'books'")) {
            return {
              values: [catalogHeaders, ['book-1', '', '', '[]', '{}', '1', '', 'sheet-1']],
            };
          }
          const range = decodeURIComponent(
            path.split('/values/')[1].split('?')[0].replaceAll('%3A', ':'),
          );
          const title = range.slice(1, range.indexOf('!', 1));
          if (init?.method === 'PUT') {
            const body = JSON.parse(String(init.body));
            if (range.includes('1:1')) values.set(title, body.values);
            else values.set(title, [...(values.get(title)?.slice(0, 1) ?? []), body.values[0]]);
            updates.push(range);
            return {};
          }
          if (range.includes('A:Z')) return { values: values.get(title) ?? [] };
          if (range.includes('1:1')) return { values: [values.get(title)?.[0] ?? []] };
        }
        throw new Error(`Unexpected path ${path}`);
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: GoogleApiClientService, useValue: api },
        { provide: GoogleDriveBootstrapService, useValue: { ensureLayout: async () => layout } },
        {
          provide: GoogleAuthService,
          useValue: {
            currentUser: signal({ email: 'reader@example.com', name: 'Reader', picture: '' }),
          },
        },
      ],
    });
    const service = TestBed.inject(GoogleDriveDomainApiService);

    await service.addDomainItem(2, 'book-1', 'CONCEPTS', {
      id: 'concept-1',
      term: 'Term',
      tags: '#tag',
    });
    expect(titles).toContain('CONCEPTS');
    expect(appended).toBe(1);
    expect(values.get('CONCEPTS')?.[1]?.[0]).toBe('concept-1');

    await service.updateDomainItem(2, 'book-1', 'CONCEPTS', {
      id: 'concept-1',
      term: 'Updated term',
      tags: '#tag',
    });
    expect(updates.some((range) => range.startsWith("'CONCEPTS'!A2:"))).toBe(true);
  });
});
