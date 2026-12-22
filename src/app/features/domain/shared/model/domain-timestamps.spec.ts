import { describe, expect, it } from 'vitest';
import { AssociationDriveMapper } from '../../associations/model/associations-drive.mapper';
import { CharacterDriveMapper } from '../../characters/model/characters-drive.mapper';
import { ConceptDriveMapper } from '../../concepts/model/concepts-drive.mapper';
import { BookEventDriveMapper } from '../../events/model/book-events-drive.mapper';
import { GlossaryDriveMapper } from '../../glossary/model/glossary-drive.mapper';
import { IndexDriveMapper } from '../../index/model/index-drive.mapper';
import { PassageDriveMapper } from '../../passages/model/passages-drive.mapper';
import { PlaceDriveMapper } from '../../places/model/places-drive.mapper';
import { QuestionDriveMapper } from '../../questions/model/questions-drive.mapper';
import { QuoteDriveMapper } from '../../quotes/model/quotes-drive.mapper';
import { RelationDriveMapper } from '../../relations/model/relations-drive.mapper';
import { Domain, DomainRaw } from './domain-shared-model';

interface TimestampMapper {
  toRecord(raw: never): Domain;
  toRaw(record: never): DomainRaw;
}

const mappers: [string, TimestampMapper][] = [
  ['INDEX', new IndexDriveMapper() as unknown as TimestampMapper],
  ['ASSOCIATIONS', new AssociationDriveMapper() as unknown as TimestampMapper],
  ['CHARACTER', new CharacterDriveMapper() as unknown as TimestampMapper],
  ['CONCEPTS', new ConceptDriveMapper() as unknown as TimestampMapper],
  ['BOOK_EVENTS', new BookEventDriveMapper() as unknown as TimestampMapper],
  ['GLOSARY', new GlossaryDriveMapper() as unknown as TimestampMapper],
  ['PASSAGES', new PassageDriveMapper() as unknown as TimestampMapper],
  ['PLACES', new PlaceDriveMapper() as unknown as TimestampMapper],
  ['QUESTIONS', new QuestionDriveMapper() as unknown as TimestampMapper],
  ['QUOTES', new QuoteDriveMapper() as unknown as TimestampMapper],
  ['RELATIONS', new RelationDriveMapper() as unknown as TimestampMapper],
];

describe('Domain timestamps', () => {
  it.each(mappers)('round-trips created and updated in %s', (_domain, mapper) => {
    const raw = {
      id: 'item', bookId: 'book', bookRow: 3, itemRow: 4, tags: '', contributor: '', syncStatus: 'synced',
      created: '2025-01-02T03:04:05.000Z', updated: '2025-02-03T04:05:06.000Z',
    } as never;

    const record = mapper.toRecord(raw);
    expect(record.created).toEqual(new Date('2025-01-02T03:04:05.000Z'));
    expect(record.updated).toEqual(new Date('2025-02-03T04:05:06.000Z'));
    expect(mapper.toRaw(record as never)).toMatchObject({
      created: '2025-01-02T03:04:05.000Z',
      updated: '2025-02-03T04:05:06.000Z',
    });
  });

  it('ignores malformed and missing raw timestamps', () => {
    const mapper = new IndexDriveMapper();
    const record = mapper.toRecord({
      id: 'item', bookId: 'book', bookRow: 3, itemRow: 4, parentId: '', name: '',
      tags: '', contributor: '', syncStatus: 'synced', created: 'not-a-date', updated: '',
    });
    expect(record.created).toBeUndefined();
    expect(record.updated).toBeUndefined();
  });
});