// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../core/services/config/config.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { StudySearchService } from '../../../../core/services/search/study-search.service';
import { IndexedDB, LocalDBService } from '../../../../shared/local-db/local-db.service';
import { GoogleAuthService } from '../../../authentication/services/google-auth-service';
import { BookRecord } from '../models/book-item.model';
import { BookDriveRepository } from './book-drive-repository';
import { BookService } from './book.service';
import { BookEntryCountService } from './book-entry-count.service';

const book = (id: string, name: string): BookRecord => ({
  id,
  name,
  isbn: '',
  thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] },
  author: '',
  language: '',
  studying: true,
  page: 0,
  pages: 0,
  updatedAt: '',
  count: 0,
  row: 2,
  syncStatus: 'synced',
});

describe('BookService catalog-only sync', () => {
  const databaseName = 'catalog-only-sync-spec';
  let database: IndexedDB;

  afterEach(async () => {
    TestBed.resetTestingModule();
    database.close();
    await Dexie.delete(databaseName);
  });

  async function setup() {
    database = new IndexedDB(databaseName);
    await database.books.bulkPut([
      { ...book('shared', 'Local'), syncStatus: 'pending' },
      book('local-only', 'Kept'),
    ]);
    await database.places.put({
      id: 'place',
      bookId: 'shared',
      bookRow: 2,
      itemRow: 2,
      name: 'Place',
      type: 'city',
      nature: 'real',
      color: '#000000',
      tags: [],
      contributor: '',
      syncStatus: 'pending',
    });
    const getBooks = vi.fn();
    const local = { indexedDB: database, clearAllTables: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: LocalDBService, useValue: local },
        { provide: BookDriveRepository, useValue: { getBooks } },
        {
          provide: BookEntryCountService,
          useValue: { recalculateBooks: vi.fn().mockResolvedValue(undefined) },
        },
        {
          provide: ConfigService,
          useValue: {
            localSampleDataEnabled: signal(false),
            isLocalSampleDataEnabled: () => false,
          },
        },
        { provide: GoogleAuthService, useValue: { idToken: () => 'token', isSignedIn: () => true, logout: vi.fn() } },
        { provide: PermissionService, useValue: { setRole: vi.fn() } },
        { provide: StudySearchService, useValue: { query: signal('') } },
      ],
    });
    const service = TestBed.inject(BookService);
    await service.loadFromLocal();
    return { service, getBooks, local };
  }

  it('adds and updates catalog entries while keeping local-only books and domains', async () => {
    const { service, getBooks, local } = await setup();
    getBooks
      .mockResolvedValueOnce({
        status: 'success',
        data: { rows: [book('shared', 'Server')], totalPages: 2 },
      })
      .mockResolvedValueOnce({
        status: 'success',
        data: { rows: [book('new', 'New')], totalPages: 2 },
      });
    await service.mergeFromRemote();
    expect(await database.books.get('shared')).toMatchObject({ name: 'Server' });
    expect(await database.books.get('local-only')).toMatchObject({ name: 'Kept' });
    expect(await database.books.get('new')).toMatchObject({ name: 'New' });
    expect(await database.places.get(['shared', 'place'])).toMatchObject({ syncStatus: 'pending' });
    expect(service.items()).toHaveLength(3);
    expect(local.clearAllTables).not.toHaveBeenCalled();
  });

  it('caches a returned personal copy without overwriting existing books or domains', async () => {
    const { service, getBooks, local } = await setup();
    const copy = { ...book('personal-copy', 'Copy'), row: 3 };
    await service.cacheBackendCopy(copy);
    expect(await database.books.get('personal-copy')).toEqual(copy);
    expect(await database.books.get('local-only')).toMatchObject({ name: 'Kept' });
    expect(await database.places.get(['shared', 'place'])).toMatchObject({ syncStatus: 'pending' });
    expect(service.items()).toContainEqual(copy);
    expect(getBooks).not.toHaveBeenCalled();
    expect(local.clearAllTables).not.toHaveBeenCalled();
  });

  it('does not partially update local data if a later page fails', async () => {
    const { service, getBooks } = await setup();
    getBooks
      .mockResolvedValueOnce({
        status: 'success',
        data: { rows: [book('shared', 'Server')], totalPages: 2 },
      })
      .mockRejectedValueOnce(new Error('offline'));
    await service.mergeFromRemote();
    expect(await database.books.get('shared')).toMatchObject({ name: 'Local' });
    expect(await database.books.count()).toBe(2);
    expect(service.errorMessage()).toBe('BOOK.ERRORS.syncFailed');
  });

  it('keeps edits made during the download and reports skipped entries', async () => {
    const { service, getBooks } = await setup();
    let finish!: (value: unknown) => void;
    getBooks.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const sync = service.mergeFromRemote();
    await vi.waitFor(() => expect(getBooks).toHaveBeenCalled());
    await database.books.put(book('shared', 'Changed during sync'));
    finish({ status: 'success', data: { rows: [book('shared', 'Server')], totalPages: 1 } });
    await sync;
    expect(await database.books.get('shared')).toMatchObject({ name: 'Changed during sync' });
    expect(service.errorMessage()).toBe('BOOK.ERRORS.catalogSyncChanged');
  });
});
