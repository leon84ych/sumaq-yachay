// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IndexedDB, LocalDBService } from '../../../../shared/local-db/local-db.service';
import { ConceptRecord } from '../model/concepts-model';
import { ConceptCategoryService } from './concept-category.service';

const concept = (bookId: string, id: string, category: string): ConceptRecord => ({
  id,
  bookId,
  bookRow: 1,
  itemRow: 2,
  term: id,
  definition: id,
  category,
  source: '',
  tags: [],
  contributor: '',
  syncStatus: 'synced',
});

describe('ConceptCategoryService', () => {
  const databaseName = 'concept-category-service-spec';

  afterEach(async () => {
    TestBed.resetTestingModule();
    await Dexie.delete(databaseName);
  });

  it('discovers and remembers categories separately for each book', async () => {
    const database = new IndexedDB(databaseName);
    TestBed.configureTestingModule({
      providers: [{ provide: LocalDBService, useValue: { indexedDB: database } }],
    });
    const service = TestBed.inject(ConceptCategoryService);
    const onError = vi.fn();
    let first: string[] = [];
    let second: string[] = [];
    const firstSubscription = service.watch(
      'first',
      (values) => {
        first = values;
      },
      onError,
    );
    const secondSubscription = service.watch(
      'second',
      (values) => {
        second = values;
      },
      onError,
    );

    await vi.waitFor(() => expect(database.isOpen()).toBe(true));
    expect(first).toEqual([]);
    await database.concepts.bulkPut([
      concept('first', '1', ' Zulu '),
      concept('first', '2', 'Alpha'),
      concept('first', '3', 'alpha'),
      concept('second', '4', 'Separate'),
    ]);
    await vi.waitFor(() => {
      expect(onError).not.toHaveBeenCalled();
      expect(first).toEqual(['Alpha', 'Zulu']);
    });
    await vi.waitFor(() => expect(second).toEqual(['Separate']));
    await service.remember('first', ' Beta ');
    await vi.waitFor(() => expect(first).toEqual(['Alpha', 'Beta', 'Zulu']));
    expect(second).toEqual(['Separate']);
    expect(onError).not.toHaveBeenCalled();

    await database.concepts.clear();
    firstSubscription.unsubscribe();
    secondSubscription.unsubscribe();
    database.close();

    const reopened = new IndexedDB(databaseName);
    expect(
      (await reopened.conceptCategories.where('bookId').equals('first').toArray())
        .map((category) => category.name)
        .sort(),
    ).toEqual(['Alpha', 'Beta', 'Zulu']);
    expect(
      (await reopened.conceptCategories.where('bookId').equals('second').toArray()).map(
        (category) => category.name,
      ),
    ).toEqual(['Separate']);
    reopened.close();
  });

  it('adds category storage when upgrading an existing version 8 database', async () => {
    const oldDatabase = new Dexie(databaseName);
    oldDatabase.version(8).stores({ concepts: '[bookId+id], bookId, id, category' });
    await oldDatabase.table('concepts').put(concept('first', '1', 'Existing'));
    oldDatabase.close();

    const database = new IndexedDB(databaseName);
    expect(await database.concepts.get(['first', '1'])).toMatchObject({ category: 'Existing' });
    await database.conceptCategories.put({ bookId: 'first', key: 'existing', name: 'Existing' });
    expect(await database.conceptCategories.get(['first', 'existing'])).toMatchObject({
      name: 'Existing',
    });
    database.close();
  });
});
