// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { ALL_AVAILABLE_DOMAINS } from '../../../features/catalog/book-detail/models/domain-sheet-config';
import { CHARACTER_ROLE_TYPES } from '../../../features/domain/characters/model/characters-model';
import { IndexedDB } from '../../../shared/local-db/local-db.service';
import {
  LOCAL_SAMPLE_BOOKS,
  LOCAL_SAMPLE_DOMAIN_TABLES,
  getLocalSampleDomainData,
  normalizeSampleDomainRow,
} from './local-sample-data';

describe('LocalSampleData fixtures', () => {
  it('uses the requested ten-color palette once per book in randomized order', async () => {
    const expectedColors = [
      '#3A7D44',
      '#5C4D7D',
      '#D17B49',
      '#2F6690',
      '#A44A3F',
      '#6A994E',
      '#B56576',
      '#4F6D7A',
      '#C49A3A',
      '#735D78',
    ];

    for (const bookRecord of LOCAL_SAMPLE_BOOKS) {
      const characters = (await getLocalSampleDomainData(bookRecord.id))['CHARACTER'];
      const colors = characters.map((character) => character['color']);

      expect(colors).toHaveLength(10);
      expect([...colors].sort()).toEqual([...expectedColors].sort());
    }
  });

  it('uses character role types and optional descriptive roles in every sample', async () => {
    for (const book of LOCAL_SAMPLE_BOOKS) {
      const characters = (await getLocalSampleDomainData(book.id))['CHARACTER'];
      expect(
        characters.some((character) => Boolean(character['role'])),
        book.id,
      ).toBe(true);
      for (const character of characters) {
        expect(CHARACTER_ROLE_TYPES, book.id).toContain(character['roleType']);
        expect(character['role'], book.id).toEqual(expect.any(String));
        expect(character, book.id).not.toHaveProperty('source');
      }
    }

    const characters = (await getLocalSampleDomainData('book-001'))['CHARACTER'];
    expect(characters.find((character) => character['name'] === 'Simon Dedalus')).toMatchObject({
      roleType: 'supporting',
      role: 'Father',
    });
  });

  it('loads the matching JSON fixture for every book item', async () => {
    const populatedDomains = [
      'INDEX',
      'CHARACTER',
      'CONCEPTS',
      'GLOSARY',
      'PASSAGES',
      'PLACES',
      'QUOTES',
    ];

    for (const bookRecord of LOCAL_SAMPLE_BOOKS) {
      const domainData = await getLocalSampleDomainData(bookRecord.id);
      expect(Object.keys(domainData).sort(), bookRecord.id).toEqual(
        [...ALL_AVAILABLE_DOMAINS].sort(),
      );

      for (const [domain, rows] of Object.entries(domainData)) {
        for (const row of rows) {
          expect(Array.isArray(row['tags']), `${bookRecord.id} ${domain} tags`).toBe(true);
          expect(row['contributor'], `${bookRecord.id} ${domain} contributor`).toBe('leon84ych');
          expect(row['syncStatus'], `${bookRecord.id} ${domain} sync status`).toBe('pending');
          expect(row, `${bookRecord.id} ${domain}`).not.toHaveProperty('tag');
          expect(row, `${bookRecord.id} ${domain}`).not.toHaveProperty('feed');
          if (domain === 'INDEX') {
            expect(row['name'], `${bookRecord.id} INDEX name`).toEqual(expect.any(String));
            expect(row['parentId'], `${bookRecord.id} INDEX parent`).toEqual(expect.any(String));
            expect(row['page'], `${bookRecord.id} INDEX page`).toMatch(/^[1-9]\d*$/);
            expect(row, `${bookRecord.id} INDEX`).not.toHaveProperty('chapter');
            expect(row, `${bookRecord.id} INDEX`).not.toHaveProperty('theme');
            expect(row, `${bookRecord.id} INDEX`).not.toHaveProperty('subtheme');
          } else {
            expect(row['page'], `${bookRecord.id} ${domain} page`).toMatch(/^[1-9]\d*$/);
            expect(Number(row['page'])).toBeLessThanOrEqual(bookRecord.pages || 100);
          }
        }
      }
      expect(
        domainData['GLOSARY'].every((row) => row['language'] === bookRecord.language),
        `${bookRecord.id} glossary language`,
      ).toBe(true);

      for (const domain of populatedDomains) {
        const rows = domainData[domain];
        expect(rows, `${bookRecord.id} ${domain}`).toHaveLength(10);
        expect(rows.every((row) => typeof row['id'] === 'string')).toBe(true);
      }
      const expectedCount = Object.values(domainData).reduce(
        (total, rows) => total + rows.length,
        0,
      );
      expect(expectedCount).toBeGreaterThan(0);

      expect(domainData['CHARACTER'].every((row) => !Object.hasOwn(row, 'archetype'))).toBe(true);
      expect(domainData['CONCEPTS'].every((row) => !Object.hasOwn(row, 'source'))).toBe(true);
      expect(
        domainData['QUOTES'].every(
          (row) =>
            typeof row['title'] === 'string' &&
            String(row['title']).trim().length > 0 &&
            String(row['title']).length <= 120,
        ),
      ).toBe(true);
      expect(
        [
          ...domainData['RELATIONS'],
          ...domainData['ASSOCIATIONS'],
          ...domainData['BOOK_EVENTS'],
        ].every((row) => !Object.hasOwn(row, 'displayRow')),
      ).toBe(true);

      const indexRows = domainData['INDEX'];
      const indexIds = new Set(indexRows.map((row) => String(row['id'])));
      for (const row of indexRows) {
        if (row['parentId'])
          expect(indexIds.has(String(row['parentId'])), bookRecord.id).toBe(true);
      }
      const depth = (id: string, visited = new Set<string>()): number => {
        if (visited.has(id)) return 100;
        visited.add(id);
        const row = indexRows.find((item) => item['id'] === id);
        const parentId = String(row?.['parentId'] ?? '');
        return parentId ? 1 + depth(parentId, visited) : 1;
      };
      const outline = (parentId: string): number[] =>
        indexRows
          .filter((row) => String(row['parentId']) === parentId)
          .flatMap((row) => [Number(row['page']), ...outline(String(row['id']))]);
      // The chapter filter relies on pages that grow along the outline.
      expect(outline(''), bookRecord.id).toEqual(outline('').sort((left, right) => left - right));
      const depths = indexRows.map((row) => depth(String(row['id'])));
      expect(Math.max(...depths), bookRecord.id).toBeGreaterThanOrEqual(2);
      expect(Math.max(...depths), bookRecord.id).toBeLessThanOrEqual(5);

      const characterIds = new Set(
        domainData['CHARACTER'].map((character) => `${bookRecord.id}-${String(character['id'])}`),
      );
      const conceptIds = new Set(
        domainData['CONCEPTS'].map((concept) => `${bookRecord.id}-${String(concept['id'])}`),
      );
      const bookEvents = domainData['BOOK_EVENTS'];
      const characterRelations = domainData['RELATIONS'];
      const conceptRelations = domainData['ASSOCIATIONS'];

      // book-001 adds three events to show threads that branch and merge.
      expect(bookEvents, bookRecord.id).toHaveLength(bookRecord.id === 'book-001' ? 7 : 4);
      const eventIds = new Set(bookEvents.map((event) => `${bookRecord.id}-${String(event['id'])}`));
      expect(
        bookEvents.every((event) =>
          ((event['followsEventIds'] ?? []) as string[]).every((id) => eventIds.has(id)),
        ),
        bookRecord.id,
      ).toBe(true);
      expect(characterRelations, bookRecord.id).toHaveLength(4);
      expect(conceptRelations, bookRecord.id).toHaveLength(4);
      expect(bookEvents.every((event) => characterIds.has(String(event['mainCharacterId'])))).toBe(
        true,
      );
      expect(
        characterRelations.every(
          (relation) =>
            characterIds.has(String(relation['sourceCharacterId'])) &&
            characterIds.has(String(relation['targetCharacterId'])),
        ),
      ).toBe(true);
      expect(
        conceptRelations.every(
          (relation) =>
            conceptIds.has(String(relation['sourceConceptId'])) &&
            conceptIds.has(String(relation['targetConceptId'])),
        ),
      ).toBe(true);
      expect(
        [...bookEvents, ...characterRelations, ...conceptRelations].every(
          (entry) => !Object.hasOwn(entry, 'displayRow'),
        ),
      ).toBe(true);
    }
  });

  it('provides at least two valid notes using the book taxonomy for every book', async () => {
    for (const book of LOCAL_SAMPLE_BOOKS) {
      const domains = await getLocalSampleDomainData(book.id);
      const notes = domains['NOTES'];
      const allowedTags = new Set(domains['INDEX'].flatMap((row) => row['tags'] as string[]));
      expect(notes.length, book.id).toBeGreaterThanOrEqual(2);
      const sampleNote = notes.find((note) => note['id'] === 'sample-note-03');
      expect(sampleNote, book.id).toBeDefined();
      expect(sampleNote?.['text'], book.id).toContain('Lorem ipsum');
      expect(String(sampleNote?.['text']).split('\n\n'), book.id).toHaveLength(3);
      for (const note of notes) {
        expect(note['id'], book.id).toEqual(expect.any(String));
        expect(String(note['title']).trim(), book.id).not.toBe('');
        expect(['Idea', 'Critic', 'Guess'], book.id).toContain(note['type']);
        expect(String(note['text']).trim().length, book.id).toBeGreaterThan(0);
        expect(String(note['text']).length, book.id).toBeLessThanOrEqual(1000);
        expect(note['color'], book.id).toMatch(/^#[0-9a-f]{6}$/i);
        expect(
          (note['tags'] as string[]).every((tag) => allowedTags.has(tag)),
          book.id,
        ).toBe(true);
      }
    }
  });

  it('provides ten localized questions with valid domain sources for every book', async () => {
    const supportedTypes = new Set(['flashcard', 'multiple-choice', 'true-false', 'open']);

    for (const bookRecord of LOCAL_SAMPLE_BOOKS) {
      const domainData = await getLocalSampleDomainData(bookRecord.id);
      const questions = domainData['QUESTIONS'];
      expect(questions, bookRecord.id).toHaveLength(10);

      for (const question of questions) {
        expect(question['question']).toBeTruthy();
        expect(question['answer']).toBeTruthy();
        expect(question['bookRow']).toBe(bookRecord.row);
        expect(supportedTypes.has(String(question['type']))).toBe(true);

        const sourceRows = domainData[String(question['sourceDomain'])];
        expect(
          sourceRows.some((row) => row['id'] === question['sourceRowId']),
          `${bookRecord.id} ${String(question['id'])} source`,
        ).toBe(true);
        const source = sourceRows.find((row) => row['id'] === question['sourceRowId']);
        if (question['sourceDomain'] !== 'INDEX') {
          expect(question['page']).toBe(source?.['page']);
        }

        if (question['type'] === 'multiple-choice' || question['type'] === 'true-false') {
          const options = question['options'] as Array<{ isCorrect: boolean }>;
          expect(options.filter((option) => option.isCorrect)).toHaveLength(1);
        }
      }
    }
  });

  it('returns empty domain data for unknown book IDs', async () => {
    const domainData = await getLocalSampleDomainData('unknown-book');

    expect(Object.values(domainData).every((rows) => rows.length === 0)).toBe(true);
  });

  it('loads the sample book entries from the bundled JSON file', () => {
    expect(LOCAL_SAMPLE_BOOKS[0]).toMatchObject({
      id: 'book-001',
      name: 'Ulysses',
      row: 1,
      syncStatus: 'pending',
    });
    expect(LOCAL_SAMPLE_BOOKS.every((book) => book.syncStatus === 'pending')).toBe(true);
    expect(new Set(LOCAL_SAMPLE_BOOKS.map((item) => item.row)).size).toBe(
      LOCAL_SAMPLE_BOOKS.length,
    );
    const isValidIsbn13 = (isbn: string): boolean => {
      if (!/^\d{13}$/.test(isbn)) return false;
      const checksum = [...isbn.slice(0, 12)].reduce(
        (sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 1 : 3),
        0,
      );
      return (10 - (checksum % 10)) % 10 === Number(isbn[12]);
    };

    expect(new Set(LOCAL_SAMPLE_BOOKS.map((item) => item.isbn)).size).toBe(
      LOCAL_SAMPLE_BOOKS.length,
    );
    for (const book of LOCAL_SAMPLE_BOOKS) {
      expect(isValidIsbn13(book.isbn), book.id).toBe(true);
      expect(book.language, book.id).toBe(book.id.includes('-es-') ? 'Spanish' : 'English');
      expect(book.language2, book.id).toBe(
        ['book-001', 'book-002'].includes(book.id)
          ? 'Spanish'
          : ['book-es-001', 'book-es-002'].includes(book.id)
            ? 'English'
            : '',
      );
      expect(book.year, book.id).toBeGreaterThan(0);
      expect(book.country, book.id).toMatch(/^[A-Z]{3}$/);
    }
  });

  it('maps every sample domain to an existing IndexedDB table', async () => {
    const database = new IndexedDB();
    const book001Data = await getLocalSampleDomainData('book-001');
    const domainTables = database.tables
      .map((table) => table.name)
      .filter(
        (name) =>
          ![
            'books',
            'tags',
            'questionAttempts',
            'metadata',
            'languages',
            'pendingDomainWrites',
            'conceptCategories',
            'themaStandards',
            'bookLookupCache',
          ].includes(name),
      );

    expect(Object.keys(LOCAL_SAMPLE_DOMAIN_TABLES).sort()).toEqual(Object.keys(book001Data).sort());
    expect(Object.values(LOCAL_SAMPLE_DOMAIN_TABLES).sort()).toEqual(domainTables.sort());
    database.close();
  });

  it('adds the attempts store without removing the v1 questions store', () => {
    const database = new IndexedDB('LocalDB-schema-test');
    const tableNames = database.tables.map((table) => table.name);

    expect(database.verno).toBeGreaterThanOrEqual(2);
    expect(tableNames).toContain('questions');
    expect(tableNames).toContain('questionAttempts');
    database.close();
  });

  it('normalizes tags and glossary word lists', () => {
    expect(
      normalizeSampleDomainRow({
        tags: ['#first', '#second'],
        synonyms: ['first term', 'alternate term'],
        antonyms: ['opposite', ' reverse '],
        feed: 5,
      }),
    ).toEqual({
      tags: ['#first', '#second'],
      synonyms: 'first term, alternate term',
      antonyms: 'opposite, reverse',
      contributor: 'leon84ych',
    });
  });

  it('updates legacy sample contributors without overwriting other contributors or content', () => {
    expect(
      normalizeSampleDomainRow({ contributor: 'Local Sample Data', term: 'Edited locally' }),
    ).toMatchObject({ contributor: 'leon84ych', term: 'Edited locally' });
    expect(normalizeSampleDomainRow({ contributor: 'student@gmail.com' })).toMatchObject({
      contributor: 'student@gmail.com',
    });
  });
});
