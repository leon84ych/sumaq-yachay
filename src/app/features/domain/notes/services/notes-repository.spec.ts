// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import Dexie, { liveQuery } from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../core/services/config/config.service';
import { IndexedDB, LocalDBService } from '../../../../shared/local-db/local-db.service';
import { NoteRaw, NoteRecord } from '../model/notes-model';
import { NoteDriveRepository } from './notes-drive-repository';
import { NoteRepository } from './notes-repository';
import { NoteQueryService } from './notes-query.service';

describe('NoteRepository refresh', () => {
  const databaseName = 'notes-refresh-spec';
  const gateway = { getDomain: vi.fn() };
  let database: IndexedDB;

  beforeEach(async () => {
    gateway.getDomain.mockReset();
    database = new IndexedDB(databaseName);
    await database.books.put({
      id: 'book-1', row: 7, name: 'Book One', author: 'Author', isbn: '', thema: { version: '1.7', mainSubject: 'FBA', additionalSubjects: [], qualifiers: [] },
      language: '', active: true, page: 0, pages: 0, updatedAt: '', count: 0,
    });
    TestBed.configureTestingModule({ providers: [
      { provide: LocalDBService, useValue: { indexedDB: database } },
      { provide: ConfigService, useValue: { isLocalSampleDataEnabled: () => false } },
      { provide: NoteDriveRepository, useValue: gateway },
    ] });
  });

  afterEach(async () => {
    TestBed.resetTestingModule();
    database.close();
    await Dexie.delete(databaseName);
  });

  it('persists every refreshed custom type per book and notifies live queries', async () => {
    const repository = TestBed.inject(NoteRepository);
    const query = TestBed.inject(NoteQueryService);
    const updates: NoteRecord[][] = [];
    const subscription = liveQuery(() => query.getNotesByBookId('book-1')).subscribe((rows) => updates.push(rows));
    const raw = (id: string, type: string): NoteRaw => ({
      id, bookId: '', bookRow: 0, itemRow: 5, title: 'Title', type, text: 'Text',
      color: '#123456', page: '12-14', tags: '#memory', contributor: '', syncStatus: 'synced',
    });
    gateway.getDomain.mockResolvedValueOnce([raw('note-1', 'Observation')]);
    await repository.getDomain(7);
    await vi.waitFor(() => expect(updates.at(-1)).toEqual([
      expect.objectContaining({ bookId: 'book-1', bookRow: 7, type: 'Observation', page: '12-14' }),
    ]));
    gateway.getDomain.mockResolvedValueOnce([raw('note-1', 'Observation'), raw('note-2', 'Reflection')]);
    await repository.getDomain(7);
    await vi.waitFor(() => expect(updates.at(-1)?.map((row) => row.type)).toEqual(['Observation', 'Reflection']));
    expect(await query.getNotesByBookId('another-book')).toEqual([]);
    subscription.unsubscribe();
  });
});
