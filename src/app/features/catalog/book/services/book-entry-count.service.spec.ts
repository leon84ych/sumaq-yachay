import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { BookEntryCountService } from './book-entry-count.service';
import { BookDriveRepository } from './book-drive-repository';
import { USE_BACKEND_DOMAIN_API } from '../../../../core/infrastructure/be-api/be-domain-mode';

describe('BookEntryCountService', () => {
  it('recalculates from all remote domains and persists the cached count', async () => {
    const book = {
      id: 'book-1',
      row: 7,
      name: 'Book',
      author: 'Author',
      isbn: '',
      thema: {
        version: '1.7' as const,
        mainSubject: 'FBA',
        additionalSubjects: [],
        qualifiers: [],
      },
      language: 'English',
      studying: true,
      page: 0,
      pages: 10,
      updatedAt: '',
      count: 1,
      syncStatus: 'synced' as const,
    };
    const booksTable = {
      get: vi.fn(async () => book),
      put: vi.fn(),
      where: vi.fn(() => ({
        equals: () => ({ first: async () => book }),
      })),
    };
    const updateItem = vi.fn().mockImplementation(async (item) => ({
      data: item,
    }));
    const getBookInfo = vi.fn().mockResolvedValue({
      data: {
        domains: [
          { id: 'INDEX', count: 4 },
          { id: 'QUOTES', count: 3 },
          { id: 'NOTES', count: 2 },
          { id: 'QUIZ_HISTORY', count: 25 },
        ],
      },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: USE_BACKEND_DOMAIN_API, useValue: false },
        { provide: LocalDBService, useValue: { indexedDB: { books: booksTable } } },
        { provide: BookDriveRepository, useValue: { getBookInfo, updateItem } },
      ],
    });
    const service = TestBed.inject(BookEntryCountService);

    expect(await service.recalculate(7)).toBe(9);
    expect(getBookInfo).toHaveBeenCalledWith(7);
    expect(booksTable.put).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'book-1',
        count: 9,
      }),
    );
    expect(updateItem).toHaveBeenCalledWith(expect.objectContaining({ count: 9 }));
  });

  it('serializes create and delete deltas without dropping below zero', async () => {
    let count = 1;
    const book = {
      id: 'book-1',
      row: 7,
      name: 'Book',
      author: 'Author',
      isbn: '',
      thema: {
        version: '1.7' as const,
        mainSubject: 'FBA',
        additionalSubjects: [],
        qualifiers: [],
      },
      language: 'English',
      studying: true,
      page: 0,
      pages: 10,
      updatedAt: '',
      count,
      syncStatus: 'synced' as const,
    };
    const booksTable = {
      get: vi.fn(async () => ({ ...book, count })),
      put: vi.fn(async (updated) => {
        count = updated.count;
      }),
      where: vi.fn(() => ({ equals: () => ({ first: async () => ({ ...book, count }) }) })),
    };
    const updateItem = vi.fn().mockImplementation(async (item) => ({ data: item }));
    TestBed.configureTestingModule({
      providers: [
        { provide: USE_BACKEND_DOMAIN_API, useValue: false },
        { provide: LocalDBService, useValue: { indexedDB: { books: booksTable } } },
        {
          provide: BookDriveRepository,
          useValue: {
            updateItem,
            getBookInfo: vi.fn(),
          },
        },
      ],
    });
    const service = TestBed.inject(BookEntryCountService);

    await Promise.all([
      service.applyCreateDelta('book-1'),
      service.applyDeleteDelta('book-1'),
      service.applyDeleteDelta('book-1'),
    ]);

    expect(count).toBe(0);
    expect(updateItem).toHaveBeenLastCalledWith(expect.objectContaining({ count: 0 }));
  });

  it('does not recount every domain after applying a reliable create delta', async () => {
    const book = {
      id: 'book-1',
      row: 7,
      count: 4,
      studying: true,
      syncStatus: 'synced' as const,
    };
    const getBookInfo = vi.fn();
    const updateItem = vi.fn().mockImplementation(async (item) => ({ data: item }));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: USE_BACKEND_DOMAIN_API, useValue: false },
        {
          provide: LocalDBService,
          useValue: {
            indexedDB: {
              books: {
                get: vi.fn(async () => book),
                put: vi.fn(),
                where: vi.fn(),
              },
            },
          },
        },
        { provide: BookDriveRepository, useValue: { getBookInfo, updateItem } },
      ],
    });

    const service = TestBed.inject(BookEntryCountService);

    expect(await service.applyCreateDelta('book-1')).toBe(5);
    expect(getBookInfo).not.toHaveBeenCalled();
  });

  it('does not write the catalog when authoritative count is unchanged', async () => {
    const book = { id: 'book-1', row: 7, count: 9 };
    const updateItem = vi.fn();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: USE_BACKEND_DOMAIN_API, useValue: false },
        {
          provide: LocalDBService,
          useValue: {
            indexedDB: {
              books: {
                where: vi.fn(() => ({ equals: () => ({ first: async () => book }) })),
              },
            },
          },
        },
        {
          provide: BookDriveRepository,
          useValue: {
            updateItem,
            getBookInfo: vi.fn().mockResolvedValue({
              data: {
                domains: [
                  { id: 'INDEX', count: 4 },
                  { id: 'CONCEPTS', count: 5 },
                  { id: 'QUIZ_HISTORY', count: 20 },
                ],
              },
            }),
          },
        },
      ],
    });

    expect(await TestBed.inject(BookEntryCountService).recalculate(7)).toBe(9);
    expect(updateItem).not.toHaveBeenCalled();
  });

  it('does not replace backend catalog counts based on an incomplete local domain cache', async () => {
    const book = { id: 'book-1', row: 7, count: 12 };
    const put = vi.fn();
    const getBookInfo = vi.fn();
    const updateItem = vi.fn();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: USE_BACKEND_DOMAIN_API, useValue: true },
        { provide: LocalDBService, useValue: { indexedDB: { books: {
          where: () => ({ equals: () => ({ first: async () => book }) }),
          get: async () => book,
          put,
        } } } },
        { provide: BookDriveRepository, useValue: { getBookInfo, updateItem } },
      ],
    });
    const service = TestBed.inject(BookEntryCountService);
    expect(await service.recalculate(7)).toBe(12);
    expect(await service.applyCreateDelta('book-1')).toBe(13);
    expect(put).toHaveBeenCalledWith(expect.objectContaining({ count: 13 }));
    expect(getBookInfo).not.toHaveBeenCalled();
    expect(updateItem).not.toHaveBeenCalled();
  });
});
