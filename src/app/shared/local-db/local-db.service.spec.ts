// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { IndexedDB, LocalDBService } from './local-db.service';
import { getLocalSampleDomainData } from '../../core/services/storage/local-sample-data';

describe('LocalDBService', () => {
  const databaseName = 'local-db-spec';

  afterEach(async () => {
    await Dexie.delete(databaseName);
  });

  it('adds attempts when upgrading a v1 database without losing existing data', async () => {
    const oldDatabase = new Dexie(databaseName);
    oldDatabase.version(1).stores({ books: 'id, row', quotes: '[bookId+id], bookId, id' });
    await oldDatabase.table('books').add({ id: 'book-1', name: 'Existing book', row: 1 });
    await oldDatabase.table('quotes').add({ bookId: 'book-1', id: 'quote-1', quote: 'Existing' });
    oldDatabase.close();

    const db = new IndexedDB(databaseName);
    expect(await db.books.get('book-1')).toMatchObject({ name: 'Existing book' });
    expect(await db.quotes.get(['book-1', 'quote-1'])).toMatchObject({ quote: 'Existing' });
    expect(db.tables.map((table) => table.name)).toContain('pendingDomainWrites');
    expect(db.tables.map((table) => table.name)).toContain('notes');
    await db.notes.put({
      id: 'note-1',
      bookId: 'book-1',
      bookRow: 1,
      itemRow: 0,
      title: 'Thought',
      type: 'Idea',
      text: 'Keep this',
      color: '#56789a',
      tags: [],
      contributor: '',
      syncStatus: 'pending',
    });
    expect(await db.notes.get(['book-1', 'note-1'])).toMatchObject({ text: 'Keep this' });
    await db.languages.put({ key: 'quechua', name: 'Quechua' });
    expect(await db.languages.get('quechua')).toEqual({ key: 'quechua', name: 'Quechua' });
    await db.questionAttempts.add({
      questionId: 'q-1',
      bookId: 'book-1',
      bookRow: 1,
      timestamp: '2026-01-01',
      userResponse: 'yes',
      isCorrect: true,
      type: 'open',
    });
    expect(await db.questionAttempts.where('bookId').equals('book-1').count()).toBe(1);
    db.close();
  });

  it('adds Notes to a v5 database while preserving existing pending writes', async () => {
    const oldDatabase = new Dexie(databaseName);
    oldDatabase.version(5).stores({
      books: 'id, row',
      pendingDomainWrites: '[domain+bookId+id], [domain+state], bookId',
    });
    await oldDatabase.table('books').add({ id: 'book-1', row: 3, name: 'Existing book' });
    await oldDatabase.table('pendingDomainWrites').add({
      domain: 'QUOTES',
      bookId: 'book-1',
      id: 'quote-1',
      state: 'queued',
      revision: 1,
    });
    oldDatabase.close();

    const db = new IndexedDB(databaseName);
    expect(await db.books.get('book-1')).toMatchObject({ name: 'Existing book' });
    expect(await db.pendingDomainWrites.get(['QUOTES', 'book-1', 'quote-1'])).toMatchObject({
      state: 'queued',
      revision: 1,
    });
    expect(await db.notes.count()).toBe(0);
    db.close();
  });

  it('migrates character roles and pending writes without changing other domains', async () => {
    const oldDatabase = new Dexie(databaseName);
    oldDatabase.version(6).stores({
      characters: '[bookId+id], bookId, id, bookRow, itemRow, role, nature, *tags',
      pendingDomainWrites: '[domain+bookId+id], [domain+state], bookId',
    });
    await oldDatabase.table('characters').bulkAdd([
      { bookId: 'book-1', id: 'c1', role: 'antagonist', source: 'Friend', name: 'Existing' },
      { bookId: 'book-1', id: 'c2', roleType: 'supporting', role: 'friend' },
    ]);
    await oldDatabase.table('pendingDomainWrites').bulkAdd([
      {
        domain: 'CHARACTER',
        bookId: 'book-1',
        id: 'c1',
        record: { role: 'protagonist', source: 'Friend' },
      },
      { domain: 'QUOTES', bookId: 'book-1', id: 'q1', record: { role: 'other' } },
    ]);
    oldDatabase.close();

    const db = new IndexedDB(databaseName);
    const character = await db.characters.get(['book-1', 'c1']);
    expect(character).toMatchObject({ name: 'Existing', roleType: 'antagonist', role: 'Friend' });
    expect(character).not.toHaveProperty('source');
    expect(await db.characters.where('roleType').equals('antagonist').count()).toBe(1);
    expect(await db.characters.get(['book-1', 'c2'])).toMatchObject({
      roleType: 'supporting',
      role: 'friend',
    });
    const pending = await db.pendingDomainWrites.get(['CHARACTER', 'book-1', 'c1']);
    expect(pending?.record).toEqual({ roleType: 'protagonist', role: 'Friend' });
    expect((await db.pendingDomainWrites.get(['QUOTES', 'book-1', 'q1']))?.record).toEqual({
      role: 'other',
    });
    db.close();
  });

  it('migrates source to role from v7 without overwriting an existing role', async () => {
    const oldDatabase = new Dexie(databaseName);
    oldDatabase.version(7).stores({
      characters: '[bookId+id], bookId, id, bookRow, itemRow, roleType, nature, *tags',
      pendingDomainWrites: '[domain+bookId+id], [domain+state], bookId',
    });
    await oldDatabase.table('characters').bulkAdd([
      { bookId: 'book-1', id: 'c1', roleType: 'supporting', source: 'Landlord' },
      { bookId: 'book-1', id: 'c2', roleType: 'supporting', role: 'Friend', source: 'Old source' },
    ]);
    await oldDatabase.table('pendingDomainWrites').add({
      domain: 'CHARACTER',
      bookId: 'book-1',
      id: 'c1',
      record: { roleType: 'supporting', source: 'Landlord' },
    });
    oldDatabase.close();

    const db = new IndexedDB(databaseName);
    const character = await db.characters.get(['book-1', 'c1']);
    expect(character).toMatchObject({ roleType: 'supporting', role: 'Landlord' });
    expect(character).not.toHaveProperty('source');
    expect(await db.characters.get(['book-1', 'c2'])).toMatchObject({
      role: 'Friend',
      source: 'Old source',
    });
    expect((await db.pendingDomainWrites.get(['CHARACTER', 'book-1', 'c1']))?.record).toEqual({
      roleType: 'supporting',
      role: 'Landlord',
    });
    db.close();
  });

  it('seeds v2 fixtures without replacing existing sample records', async () => {
    const service = new LocalDBService();
    const db = new IndexedDB(databaseName);
    Object.defineProperty(service, 'indexedDB', { value: db });
    await db.characters.put({
      id: 'book-001-sample-character-01',
      bookId: 'book-001',
      bookRow: 1,
      itemRow: 2,
      name: 'Edited',
      roleType: 'protagonist',
      nature: 'fictitious',
      description: '',
      role: '',
      color: '',
      tags: [],
      contributor: '',
      syncStatus: 'pending',
    });
    await Promise.all([service.seedLocalSampleData(), service.seedLocalSampleData()]);
    expect(await db.books.get('book-001')).toBeDefined();
    const sampleData = await getLocalSampleDomainData('book-001');
    expect((await db.books.get('book-001'))?.count).toBe(
      Object.values(sampleData).reduce((total, rows) => total + rows.length, 0),
    );
    expect(await db.notes.where('bookId').equals('book-001').count()).toBe(2);
    expect(await db.notes.where('bookId').equals('book-es-010').count()).toBe(2);
    expect(await db.characters.get(['book-001', 'book-001-sample-character-01'])).toMatchObject({
      name: 'Edited',
      syncStatus: 'pending',
    });
    expect(await db.characters.get(['book-001', 'book-001-sample-character-02'])).toMatchObject({
      roleType: expect.any(String),
      role: 'Ulysses',
    });
    const relation = await db.relations.where('bookId').equals('book-001').first();
    expect(relation).toBeDefined();
    expect(await db.characters.get(['book-001', relation!.sourceCharacterId])).toBeDefined();
    expect(await db.questions.where('bookId').equals('book-001').first()).toMatchObject({
      bookId: 'book-001',
      options: expect.any(Array),
    });
    db.close();
  });

  it('does not restore deleted sample records after reopening', async () => {
    const db = new IndexedDB(databaseName);
    const first = new LocalDBService();
    Object.defineProperty(first, 'indexedDB', { value: db });
    await first.seedLocalSampleData();
    await db.books.delete('book-001');
    await db.characters.delete(['book-002', 'book-002-sample-character-01']);
    await db.notes.delete(['book-002', 'book-002-sample-note-01']);
    db.close();

    const reopened = new IndexedDB(databaseName);
    const second = new LocalDBService();
    Object.defineProperty(second, 'indexedDB', { value: reopened });
    await second.seedLocalSampleData();
    expect(await reopened.books.get('book-001')).toBeUndefined();
    expect(
      await reopened.characters.get(['book-002', 'book-002-sample-character-01']),
    ).toBeUndefined();
    expect(await reopened.notes.get(['book-002', 'book-002-sample-note-01'])).toBeUndefined();
    expect(await reopened.books.get('book-002')).toBeDefined();
    reopened.close();
  });

  it('seeds sample data again after clearing the local database in the same session', async () => {
    const service = new LocalDBService();
    const db = new IndexedDB(databaseName);
    Object.defineProperty(service, 'indexedDB', { value: db });
    await service.seedLocalSampleData();
    await service.clearAllTables();

    await service.seedLocalSampleData();

    expect(await db.books.count()).toBe(20);
    expect(await db.characters.where('bookId').equals('book-001').count()).toBe(10);
    db.close();
  });
});
