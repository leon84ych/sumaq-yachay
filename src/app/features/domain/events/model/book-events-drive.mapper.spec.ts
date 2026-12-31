import { describe, expect, it } from 'vitest';
import { BookEventDriveMapper } from './book-events-drive.mapper';
import { BookEventRaw, EventRecord } from './event-model';

const record: EventRecord = {
  id: 'e-1',
  bookId: 'book-1',
  bookRow: 2,
  itemRow: 5,
  mainCharacterId: 'c-main',
  secondaryCharacterIds: ['c-1', 'c-2', 'c-3'],
  eventOrder: 1,
  event: 'Event',
  description: '',
  color: '#D4A373',
  page: '',
  tags: [],
  contributor: '',
  syncStatus: 'synced',
};

describe('BookEventDriveMapper secondaryCharacterIds', () => {
  const mapper = new BookEventDriveMapper();

  it('serializes the record array as a pipe-separated string', () => {
    expect(mapper.toRaw(record).secondaryCharacterIds).toBe('c-1|c-2|c-3');
    expect(mapper.toRowValues(record)[3]).toBe('c-1|c-2|c-3');
  });

  it('stores the followed events in one cell and reads the former single one', () => {
    const raw = mapper.toRaw({ ...record, followsEventIds: ['e-0', 'e-9'] });

    expect(raw.followsEventIds).toBe('e-0|e-9');
    expect(mapper.toRecord(raw).followsEventIds).toEqual(['e-0', 'e-9']);
    const legacy = { ...raw, followsEventIds: '', followsEventId: 'e-0' };
    expect(mapper.toRecord(legacy).followsEventIds).toEqual(['e-0']);
    expect(mapper.toRaw({ ...record, followsEventIds: [] }).followsEventId).toBe('');
  });

  it('includes the page range in the serialized row', () => {
    expect(mapper.toRowValues({ ...record, page: '12-14' }).at(-1)).toBe('12-14');
  });

  it('parses a pipe-separated raw string into an array', () => {
    const raw = { ...mapper.toRaw(record), secondaryCharacterIds: ' c-1 | c-2||c-3 ' } as BookEventRaw;

    expect(mapper.toRecord(raw).secondaryCharacterIds).toEqual(['c-1', 'c-2', 'c-3']);
  });

  it('returns an empty array for empty values and corrupted Java array dumps', () => {
    const toIds = (value: unknown) =>
      mapper.toRecord({ ...mapper.toRaw(record), secondaryCharacterIds: value } as BookEventRaw)
        .secondaryCharacterIds;

    expect(toIds('')).toEqual([]);
    expect(toIds(undefined)).toEqual([]);
    expect(toIds('[Ljava.lang.Object;@6d06d69c')).toEqual([]);
  });
});
