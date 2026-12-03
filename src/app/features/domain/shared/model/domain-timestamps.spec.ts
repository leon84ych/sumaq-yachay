import { describe, expect, it } from 'vitest';
import { AssociationGASMapper } from '../../associations/model/associations-gas.mapper';
import { CharacterGASMapper } from '../../characters/model/characters-gas.mapper';
import { ConceptGASMapper } from '../../concepts/model/concepts-gas.mapper';
import { BookEventGASMapper } from '../../events/model/book-events-gas.mapper';
import { GlossaryGASMapper } from '../../glossary/model/glossary-gas.mapper';
import { IndexGASMapper } from '../../index/model/index-gas.mapper';
import { PassageGASMapper } from '../../passages/model/passages-gas.mapper';
import { PlaceGASMapper } from '../../places/model/places-gas.mapper';
import { QuestionGASMapper } from '../../questions/model/questions-gas.mapper';
import { QuoteGASMapper } from '../../quotes/model/quotes-gas.mapper';
import { RelationGASMapper } from '../../relations/model/relations-gas.mapper';
import { Domain, DomainRaw } from './domain-shared-model';

interface TimestampMapper {
  toRecord(raw: never): Domain;
  toRaw(record: never): DomainRaw;
}

const mappers: [string, TimestampMapper][] = [
  ['INDEX', new IndexGASMapper() as unknown as TimestampMapper],
  ['ASSOCIATIONS', new AssociationGASMapper() as unknown as TimestampMapper],
  ['CHARACTER', new CharacterGASMapper() as unknown as TimestampMapper],
  ['CONCEPTS', new ConceptGASMapper() as unknown as TimestampMapper],
  ['BOOK_EVENTS', new BookEventGASMapper() as unknown as TimestampMapper],
  ['GLOSARY', new GlossaryGASMapper() as unknown as TimestampMapper],
  ['PASSAGES', new PassageGASMapper() as unknown as TimestampMapper],
  ['PLACES', new PlaceGASMapper() as unknown as TimestampMapper],
  ['QUESTIONS', new QuestionGASMapper() as unknown as TimestampMapper],
  ['QUOTES', new QuoteGASMapper() as unknown as TimestampMapper],
  ['RELATIONS', new RelationGASMapper() as unknown as TimestampMapper],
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
    const mapper = new IndexGASMapper();
    const record = mapper.toRecord({
      id: 'item', bookId: 'book', bookRow: 3, itemRow: 4, chapter: '', theme: '', subtheme: '',
      tags: '', contributor: '', syncStatus: 'synced', created: 'not-a-date', updated: '',
    });
    expect(record.created).toBeUndefined();
    expect(record.updated).toBeUndefined();
  });
});