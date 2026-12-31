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

  it('adds the graph arrangements to an existing database without losing data', async () => {
    const previous = new Dexie(databaseName);
    previous.version(1).stores({ metadata: 'key' });
    await previous.table('metadata').put({ key: 'kept' });
    previous.close();

    const db = new IndexedDB(databaseName);
    await db.open();

    expect(await db.metadata.get('kept')).toBeDefined();
    expect(await db.graphArrangements.count()).toBe(0);
    db.close();
  });

  it('creates the complete final schema', async () => {
    const db = new IndexedDB(databaseName);
    await db.open();

    expect(db.verno).toBe(2);
    expect(db.tables.map((table) => table.name).sort()).toEqual([
      'associations',
      'bookEvents',
      'bookLookupCache',
      'books',
      'characters',
      'conceptCategories',
      'concepts',
      'glossary',
      'graphArrangements',
      'indexes',
      'languages',
      'metadata',
      'notes',
      'passages',
      'pendingDomainWrites',
      'places',
      'questionAttempts',
      'questions',
      'quizSessions',
      'quotes',
      'relations',
      'tags',
      'themaStandards',
    ]);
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
