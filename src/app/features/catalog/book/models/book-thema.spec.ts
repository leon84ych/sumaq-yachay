import { describe, expect, it } from 'vitest';
import { BookGASMapper } from './book-gas.mapper';
import { normalizeThema, serializeThema } from './book-item.model';

describe('book Thema mapping', () => {
  it('serializes only the compact canonical Thema payload for GAS', () => {
    const classification = {
      version: '1.7' as const,
      mainSubject: 'FBA',
      additionalSubjects: ['QDTN'],
      qualifiers: ['1DDB', '3MP'],
    };
    expect(serializeThema(classification)).toBe(
      '{"v":"1.7","m":"FBA","a":["QDTN"],"q":["1DDB","3MP"]}',
    );
    expect(normalizeThema(serializeThema(classification))).toEqual(classification);
  });

  it('maps a GAS string to the client object and back to a string', () => {
    const mapper = new BookGASMapper();
    const raw = {
      id: 'book',
      isbn: '',
      thema: '{"v":"1.7","m":"FBA","a":["QDTN"],"q":["1DDB"]}',
      name: 'Book',
      author: 'Author',
      language: 'English',
      active: true,
      page: 0,
      pages: 100,
      updatedAt: '',
      count: 0,
      row: 2,
    };
    const record = mapper.toRecord(raw);
    expect(record.thema).toEqual({
      version: '1.7',
      mainSubject: 'FBA',
      additionalSubjects: ['QDTN'],
      qualifiers: ['1DDB'],
    });
    expect(mapper.toRaw(record).thema).toBe(raw.thema);
  });

  it('treats missing legacy classification as Thema-required instead of crashing', () => {
    const mapper = new BookGASMapper();
    const record = mapper.toRecord({
      id: 'legacy',
      isbn: '',
      name: 'Legacy',
      author: '',
      language: 'English',
      active: true,
      page: 0,
      pages: 0,
      updatedAt: '',
      count: 0,
      row: 2,
    });
    expect(record.thema).toEqual({
      version: '1.7',
      mainSubject: '',
      additionalSubjects: [],
      qualifiers: [],
    });
  });
});
