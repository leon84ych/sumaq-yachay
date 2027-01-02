// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { firstValueFrom, Observable, of } from 'rxjs';
import { ConfigService } from '../../../../core/services/config/config.service';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { BookDriveRepository } from './book-drive-repository';
import { BookService } from './book.service';
import { GoogleAuthService } from '../../../authentication/services/google-auth-service';

describe('BookService', () => {
  let logoutSpy: ReturnType<typeof vi.fn>;
  let getBooksSpy: ReturnType<typeof vi.fn<(...args: unknown[]) => Observable<unknown>>>;
  let idToken: ReturnType<typeof signal<string | null>>;
  let booksToArray: ReturnType<typeof vi.fn>;
  let bulkPutSpy: ReturnType<typeof vi.fn>;
  let clearAllTablesSpy: ReturnType<typeof vi.fn>;
  let createBookSpy: ReturnType<typeof vi.fn<(...args: unknown[]) => Observable<unknown>>>;
  let seedLocalSampleDataSpy: ReturnType<typeof vi.fn>;
  let deleteBookSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    logoutSpy = vi.fn();
    idToken = signal<string | null>(null);
    booksToArray = vi.fn().mockResolvedValue([]);
    bulkPutSpy = vi.fn().mockResolvedValue(undefined);
    clearAllTablesSpy = vi.fn().mockResolvedValue(undefined);
    createBookSpy = vi.fn((..._args: unknown[]) => of<unknown>());
    seedLocalSampleDataSpy = vi.fn().mockResolvedValue(undefined);
    deleteBookSpy = vi.fn().mockResolvedValue(undefined);
    getBooksSpy = vi.fn((..._args: unknown[]) =>
      of({
        status: 'error',
        message: 'Error: Authentication error: Invalid or expired Google token.',
      }),
    );

    TestBed.configureTestingModule({
      providers: [
        BookService,
        {
          provide: LocalDBService,
          useValue: {
            seedLocalSampleData: seedLocalSampleDataSpy,
            indexedDB: {
              tables: [],
              transaction: async (_mode: string, _table: unknown, operation: () => Promise<void>) =>
                operation(),
              books: {
                toArray: booksToArray,
                clear: vi.fn().mockResolvedValue(undefined),
                bulkPut: bulkPutSpy,
                put: vi.fn().mockResolvedValue(undefined),
                delete: deleteBookSpy,
              },
            },
          },
        },
        {
          provide: BookDriveRepository,
          useValue: {
            getBooks: (...args: unknown[]) => firstValueFrom(getBooksSpy(...args)),
            createItem: (...args: unknown[]) => firstValueFrom(createBookSpy(...args)),
            deleteItem: vi.fn().mockResolvedValue({ status: 'success' }),
          },
        },
        {
          provide: GoogleAuthService,
          useValue: {
            idToken: () => idToken(),
            isSignedIn: () => !!idToken(),
            logout: logoutSpy,
          },
        },
      ],
    });
  });

  it('logs out the user when Google says the token is invalid or expired', async () => {
    idToken.set('valid-token');
    const service = TestBed.inject(BookService);

    await service.syncFromRemote();

    expect(logoutSpy).toHaveBeenCalled();
  });

  it('clears local data when the remote books list is empty', async () => {
    idToken.set('valid-token');
    getBooksSpy.mockReturnValue(
      of({
        status: 'success',
        timestamp: '2026-01-01T00:00:00.000Z',
        data: { rows: [], totalPages: 0 },
      }),
    );
    const service = TestBed.inject(BookService);

    await service.syncFromRemote();

    expect(clearAllTablesSpy).toHaveBeenCalledOnce();
    expect(service.items()).toEqual([]);
    expect(service.errorMessage()).toBeNull();
  });

  it('does not seed fabricated records when the local book is empty', async () => {
    const service = TestBed.inject(BookService);

    await service.loadFromLocal();

    expect(service.items()).toEqual([]);
    expect(bulkPutSpy).not.toHaveBeenCalled();
  });

  it('caches a returned personal copy without creating another remote book', async () => {
    const service = TestBed.inject(BookService);
    await service.loadFromLocal();
    const book = {
      id: 'personal-copy', row: 3, name: 'Shared', author: 'Writer', isbn: '9780306406157',
      language: 'English', studying: true, page: 0, pages: 250, updatedAt: '2026-01-01',
      syncStatus: 'synced' as const,
      thema: { version: '1.7' as const, mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] },
    };
    await service.cacheBackendCopy(book);
    expect(TestBed.inject(LocalDBService).indexedDB.books.put).toHaveBeenCalledWith(book);
    expect(service.items()).toContainEqual(book);
    expect(createBookSpy).not.toHaveBeenCalled();
    await expect(service.cacheBackendCopy({ ...book, row: 0 })).rejects.toThrow();
  });

  it('removes a stale pending duplicate when the synced canonical book exists', async () => {
    const pending = {
      id: 'temporary',
      row: 7,
      name: 'Book',
      author: 'Author',
      isbn: '9780000000000',
      syncStatus: 'pending',
    };
    const synced = { ...pending, id: 'canonical', syncStatus: 'synced' };
    booksToArray.mockResolvedValue([pending, synced]);
    const service = TestBed.inject(BookService);

    await service.loadFromLocal();

    expect(deleteBookSpy).toHaveBeenCalledWith('temporary');
    expect(service.items()).toEqual([synced]);
  });

  it('reports loading while the initial IndexedDB book read is pending', async () => {
    let resolveLocal: ((items: unknown[]) => void) | undefined;
    booksToArray.mockImplementation(
      () =>
        new Promise<unknown[]>((resolve) => {
          resolveLocal = resolve;
        }),
    );

    const service = TestBed.inject(BookService);
    await Promise.resolve();

    expect(service.isLoading()).toBe(true);

    resolveLocal?.([]);
    await Promise.resolve();
    expect(service.isLoading()).toBe(false);
  });

  it('gets the book after authentication changes the token signal', async () => {
    TestBed.inject(BookService);

    idToken.set('valid-token');
    TestBed.flushEffects();
    await Promise.resolve();

    expect(getBooksSpy).toHaveBeenCalled();
  });

  it('loads local sample data and skips book requests when enabled', async () => {
    const configService = TestBed.inject(ConfigService);
    configService.setLocalSampleDataEnabled(true);
    idToken.set('valid-token');
    const service = TestBed.inject(BookService);
    TestBed.flushEffects();

    await vi.waitFor(() => expect(seedLocalSampleDataSpy).toHaveBeenCalledOnce());
    await service.syncFromRemote();

    expect(service['permissionService'].role()).toBe('admin');
    expect(getBooksSpy).not.toHaveBeenCalled();
  });

  it('persists book changes without POSTing in LocalSampleData mode', async () => {
    TestBed.inject(ConfigService).setLocalSampleDataEnabled(true);
    const service = TestBed.inject(BookService);

    await service.saveItem(
      {
        id: 'local-book-entry',
        thema: {
          version: '1.7' as const,
          mainSubject: 'FBA',
          additionalSubjects: [],
          qualifiers: [],
        },
        name: 'Local entry',
        author: 'Local user',
        isbn: '',
        language: 'English',
        studying: true,
        page: 0,
        pages: 0,
        count: 0,
        row: 0,
      },
      false,
    );

    expect(createBookSpy).not.toHaveBeenCalled();
    expect(service.items()[0]).toMatchObject({ row: 1, syncStatus: 'synced' });
  });

  it('removes the temporary pending ID after the backend returns a canonical ID', async () => {
    idToken.set('backend-session');
    createBookSpy.mockReturnValue(
      of({
        status: 'success',
        data: {
          id: 'server-book-id',
          row: 12,
          externalId: 'temporary-book-id',
          version: 1,
          score: 8,
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      }),
    );
    const service = TestBed.inject(BookService);

    await service.saveItem(
      {
        id: 'temporary-book-id',
        thema: {
          version: '1.7' as const,
          mainSubject: 'FBA',
          additionalSubjects: [],
          qualifiers: [],
        },
        name: 'Backend entry',
        author: 'Reader',
        isbn: '',
        language: 'English',
        studying: true,
        page: 0,
        pages: 0,
        count: 0,
        row: 0,
        syncStatus: 'pending',
      },
      false,
    );

    expect(deleteBookSpy).toHaveBeenCalledWith('temporary-book-id');
    expect(service.items()).toEqual([
      expect.objectContaining({
        id: 'server-book-id',
        row: 12,
        externalId: 'temporary-book-id',
        version: 1,
        score: 8,
        syncStatus: 'synced',
      }),
    ]);
  });
});
