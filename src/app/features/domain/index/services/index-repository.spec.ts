// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IndexedDB, LocalDBService } from '../../../../shared/local-db/local-db.service';
import { IndexDriveRepository } from './index-drive-repository';
import { IndexRepository } from './index-repository';

describe('IndexRepository remote refresh', () => {
  const databaseName = 'index-refresh-spec';
  let database: IndexedDB;

  beforeEach(() => {
    database = new IndexedDB(databaseName);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        IndexRepository,
        { provide: LocalDBService, useValue: { indexedDB: database } },
        {
          provide: IndexDriveRepository,
          useValue: {
            getDomain: vi.fn().mockResolvedValue([
              { id: 'remote-1', bookId: 'book-1', itemRow: 2, parentId: '', name: 'Updated', page: '1', tags: '#remote', contributor: 'server', syncStatus: 'synced' },
              { id: 'local-pending', bookId: 'book-1', itemRow: 3, parentId: '', name: 'Server copy', page: '', tags: '', contributor: 'server', syncStatus: 'synced' },
            ]),
          },
        },
      ],
    });
  });

  afterEach(async () => {
    database.close();
    await Dexie.delete(databaseName);
  });

  it('replaces stale synced rows but preserves pending and failed local edits', async () => {
    await database.books.add({ id: 'book-1', row: 7, name: 'Book', author: 'Author', isbn: '', language: 'English', thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] }, active: true, page: 0, pages: 0, count: 0, updatedAt: '' });
    await database.indexes.bulkPut([
      { id: 'stale', bookId: 'book-1', bookRow: 7, itemRow: 1, parentId: '', name: 'Stale', tags: [], contributor: '', syncStatus: 'synced' },
      { id: 'local-pending', bookId: 'book-1', bookRow: 7, itemRow: 3, parentId: '', name: 'My edit', tags: [], contributor: '', syncStatus: 'pending' },
      { id: 'local-error', bookId: 'book-1', bookRow: 7, itemRow: 4, parentId: '', name: 'Retry me', tags: [], contributor: '', syncStatus: 'error' },
    ]);

    const refreshed = await TestBed.inject(IndexRepository).getDomain(7);

    expect(await database.indexes.get(['book-1', 'stale'])).toBeUndefined();
    expect(await database.indexes.get(['book-1', 'remote-1'])).toMatchObject({ name: 'Updated', syncStatus: 'synced' });
    expect(await database.indexes.get(['book-1', 'local-pending'])).toMatchObject({ name: 'My edit', syncStatus: 'pending' });
    expect(await database.indexes.get(['book-1', 'local-error'])).toMatchObject({ name: 'Retry me', syncStatus: 'error' });
    expect(refreshed.map((record) => record.id).sort()).toEqual(['local-error', 'local-pending', 'remote-1']);
  });

  it('keeps pending rows visible when the remote Index is empty', async () => {
    await database.books.add({ id: 'book-1', row: 7, name: 'Book', author: 'Author', isbn: '', language: 'English', thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] }, active: true, page: 0, pages: 0, count: 0, updatedAt: '' });
    const pending = { id: 'local-pending', bookId: 'book-1', bookRow: 7, itemRow: 3, parentId: '', name: 'My edit', tags: [], contributor: '', syncStatus: 'pending' as const };
    await database.indexes.put(pending);
    TestBed.inject(IndexDriveRepository).getDomain = vi.fn().mockResolvedValue([]);

    expect(await TestBed.inject(IndexRepository).getDomain(7)).toEqual([pending]);
    expect(await database.indexes.get(['book-1', 'local-pending'])).toEqual(pending);
  });

  it('does not erase or overwrite a write that completes during an older remote refresh', async () => {
    await database.books.add({ id: 'book-1', row: 7, name: 'Book', author: 'Author', isbn: '', language: 'English', thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] }, active: true, page: 0, pages: 0, count: 0, updatedAt: '' });
    const existing = { id: 'edited', bookId: 'book-1', bookRow: 7, itemRow: 2, parentId: '', name: 'Original', tags: [], contributor: '', syncStatus: 'synced' as const };
    await database.indexes.put(existing);
    let resolveRemote!: (rows: unknown[]) => void;
    const getDomain = vi.fn().mockReturnValue(new Promise(resolve => { resolveRemote = resolve; }));
    TestBed.inject(IndexDriveRepository).getDomain = getDomain;
    const refresh = TestBed.inject(IndexRepository).getDomain(7);
    await vi.waitFor(() => expect(getDomain).toHaveBeenCalledOnce());
    await database.indexes.put({ ...existing, name: 'Edited locally' });
    await database.indexes.put({ ...existing, id: 'new-synced', name: 'New local write' });
    resolveRemote([{ ...existing, name: 'Old server data', tags: '' }]);
    await refresh;
    expect(await database.indexes.get(['book-1', 'edited'])).toMatchObject({ name: 'Edited locally' });
    expect(await database.indexes.get(['book-1', 'new-synced'])).toMatchObject({ name: 'New local write' });
  });

  it('does not restore an item deleted while an older remote refresh is in flight', async () => {
    await database.books.add({ id: 'book-1', row: 7, name: 'Book', author: 'Author', isbn: '', language: 'English', thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] }, active: true, page: 0, pages: 0, count: 0, updatedAt: '' });
    const existing = { id: 'deleted', bookId: 'book-1', bookRow: 7, itemRow: 2, parentId: '', name: 'Node', tags: [], contributor: '', syncStatus: 'synced' as const };
    await database.indexes.put(existing);
    let resolveRemote!: (rows: unknown[]) => void;
    const getDomain = vi.fn().mockReturnValue(new Promise(resolve => { resolveRemote = resolve; }));
    TestBed.inject(IndexDriveRepository).getDomain = getDomain;
    const refresh = TestBed.inject(IndexRepository).getDomain(7);
    await vi.waitFor(() => expect(getDomain).toHaveBeenCalledOnce());
    await database.indexes.delete(['book-1', 'deleted']);
    resolveRemote([{ ...existing, tags: '' }]);
    expect(await refresh).toEqual([]);
    expect(await database.indexes.get(['book-1', 'deleted'])).toBeUndefined();
  });
});
