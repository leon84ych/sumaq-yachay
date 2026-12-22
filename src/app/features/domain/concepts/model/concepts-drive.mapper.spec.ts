import { describe, expect, it } from 'vitest';
import { ConceptDriveMapper } from './concepts-drive.mapper';
import { ConceptRaw, ConceptRecord } from './concepts-model';

const mapper = new ConceptDriveMapper();

const raw: ConceptRaw = {
  id: 'concept-1',
  book: 'Catalog book',
  author: 'Catalog author',
  bookId: 'book-1',
  bookRow: 7,
  itemRow: 15,
  term: 'Eternal return',
  definition: 'The same life repeats infinitely.',
  category: 'principle-axiom',
  page: '12-14',
  tags: '#one|#two',
  syncStatus: 'synced',
  contributor: 'admin@example.com',
  created: '2025-01-02T03:04:05.000Z',
  updated: '2025-01-03T03:04:05.000Z',
};

describe('ConceptDriveMapper', () => {
  it('maps raw Drive values to a record keeping bookRow and itemRow distinct', () => {
    expect(mapper.toRecord(raw)).toEqual({
      id: 'concept-1',
      book: 'Catalog book',
      author: 'Catalog author',
      bookId: 'book-1',
      bookRow: 7,
      itemRow: 15,
      term: 'Eternal return',
      definition: 'The same life repeats infinitely.',
      category: 'principle-axiom',
      page: '12-14',
      tags: ['#one', '#two'],
      syncStatus: 'synced',
      contributor: 'admin@example.com',
      created: new Date('2025-01-02T03:04:05.000Z'),
      updated: new Date('2025-01-03T03:04:05.000Z'),
    });
  });

  it('falls back to pending for unknown sync statuses and empty values for missing fields', () => {
    const record = mapper.toRecord({
      ...raw,
      syncStatus: 'unknown',
      tags: '',
      category: undefined as unknown as string,
    });

    expect(record.syncStatus).toBe('pending');
    expect(record.tags).toEqual([]);
    expect(record.category).toBe('');
  });

  it('serializes tags and preserves row metadata in toRaw', () => {
    const record: ConceptRecord = { ...mapper.toRecord(raw), syncStatus: 'pending' };

    expect(mapper.toRaw(record)).toEqual({ ...raw, syncStatus: 'pending' });
  });

  it('round-trips tags and sync status', () => {
    const record = mapper.toRecord(raw);

    expect(mapper.toRecord(mapper.toRaw(record))).toEqual(record);
  });

  it('builds row values in the declared column order', () => {
    expect(mapper.toRowValues(mapper.toRecord(raw))).toEqual([
      'concept-1',
      15,
      'Eternal return',
      'The same life repeats infinitely.',
      'principle-axiom',
      '#one|#two',
      'admin@example.com',
      'synced',
      '12-14',
    ]);
  });

  it('round-trips persisted Feed state', () => {
    const record: ConceptRecord = {
      ...mapper.toRecord(raw),
      interval: 8,
      forgotten: 2,
      recalled: 3,
      lastSeen: new Date('2026-12-12T10:00:00.000Z'),
      lastReview: new Date('2026-12-12T11:00:00.000Z'),
    };

    expect(mapper.toRecord(mapper.toRaw(record))).toEqual(record);
  });
});
