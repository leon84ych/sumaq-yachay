import { describe, expect, it } from 'vitest';
import {
  ALL_AVAILABLE_DOMAINS,
  DOMAIN_DEFINITIONS,
  FEED_STATE_HEADERS,
  DOMAIN_TAB_ORDER,
  getDefaultHeadersForDomain,
  sortDomainTabs,
} from './domain-sheet-config';

describe('domain sheet configuration', () => {
  it('adds Feed state headers only to Feed-backed domains', () => {
    expect(getDefaultHeadersForDomain('CONCEPTS').slice(-FEED_STATE_HEADERS.length)).toEqual(
      FEED_STATE_HEADERS,
    );
    expect(getDefaultHeadersForDomain('INDEX')).not.toEqual(
      expect.arrayContaining([...FEED_STATE_HEADERS]),
    );
    expect(getDefaultHeadersForDomain('QUESTIONS')).not.toEqual(
      expect.arrayContaining([...FEED_STATE_HEADERS]),
    );
  });

  it('keeps all supported domains and their default headers in one registry', () => {
    expect(new Set(ALL_AVAILABLE_DOMAINS)).toEqual(
      new Set([
        'INDEX',
        'QUOTES',
        'CONCEPTS',
        'PASSAGES',
        'CHARACTER',
        'PLACES',
        'BOOK_EVENTS',
        'RELATIONS',
        'ASSOCIATIONS',
        'GLOSARY',
        'NOTES',
        'QUESTIONS',
      ]),
    );
    expect(DOMAIN_DEFINITIONS.INDEX.headers).toEqual([
      'id',
      'parentId',
      'name',
      'page',
      'tags',
      'syncStatus',
      'book',
      'author',
      'created',
      'updated',
    ]);
    expect(DOMAIN_DEFINITIONS.QUOTES.headers).toContain('tags');
    expect(DOMAIN_DEFINITIONS.CONCEPTS.headers).not.toContain('source');
    expect(DOMAIN_DEFINITIONS.NOTES.headers).toEqual([
      'id',
      'title',
      'type',
      'text',
      'color',
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'book',
      'author',
      'created',
      'updated',
    ]);
    for (const definition of Object.values(DOMAIN_DEFINITIONS)) {
      expect(definition.headers).not.toContain('feed');
      expect(definition.headers).toContain('book');
      expect(definition.headers).toContain('author');
      expect(definition.headers).toContain('created');
      expect(definition.headers).toContain('updated');
    }
    for (const [domain, definition] of Object.entries(DOMAIN_DEFINITIONS)) {
      expect(definition.headers.includes('page')).toBe(true);
    }
    expect(DOMAIN_DEFINITIONS.BOOK_EVENTS.headers).toEqual([
      'id',
      'mainCharacterId',
      'secondaryCharacterIds',
      'placeId',
      'dateTimeStart',
      'dateTimeEnd',
      'dateLabel',
      'eventOrder',
      'event',
      'description',
      'color',
      'book',
      'author',
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'created',
      'updated',
      'followsEventIds',
    ]);
    expect(DOMAIN_DEFINITIONS.RELATIONS.headers).toEqual([
      'id',
      'sourceCharacterId',
      'targetCharacterId',
      'relationType',
      'directed',
      'description',
      'color',
      'book',
      'author',
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'created',
      'updated',
    ]);
    expect(DOMAIN_DEFINITIONS.ASSOCIATIONS.headers).toEqual([
      'id',
      'sourceConceptId',
      'targetConceptId',
      'relationType',
      'directed',
      'description',
      'color',
      'book',
      'author',
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'created',
      'updated',
    ]);
    expect(getDefaultHeadersForDomain('book_events')).toEqual([
      ...DOMAIN_DEFINITIONS.BOOK_EVENTS.headers,
      ...FEED_STATE_HEADERS,
    ]);
    expect(DOMAIN_DEFINITIONS.PASSAGES.headers).toEqual([
      'id',
      'title',
      'passageText',
      'book',
      'author',
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'created',
      'updated',
    ]);
    expect(DOMAIN_DEFINITIONS.CHARACTER.headers).toEqual([
      'id',
      'name',
      'roleType',
      'role',
      'nature',
      'description',
      'color',
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'book',
      'author',
      'created',
      'updated',
    ]);
    expect(DOMAIN_DEFINITIONS.GLOSARY.headers).toEqual([
      'id',
      'term',
      'language',
      'definition',
      'partOfSpeech',
      'etymology',
      'synonyms',
      'antonyms',
      'contextSentence',
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'book',
      'author',
      'created',
      'updated',
    ]);
    expect(DOMAIN_DEFINITIONS.QUESTIONS.headers).toEqual([
      'id',
      'question',
      'answer',
      'type',
      'options',
      'sourceDomain',
      'sourceRowId',
      'sourceTerm',
      'bookRow',
      'bookName',
      'page',
      'difficulty',
      'aiGenerated',
      'tags',
      'contributor',
      'syncStatus',
      'book',
      'author',
      'created',
      'updated',
    ]);
  });

  it('normalizes domain names when retrieving headers', () => {
    expect(getDefaultHeadersForDomain('quotes')).toEqual([
      ...DOMAIN_DEFINITIONS.QUOTES.headers,
      ...FEED_STATE_HEADERS,
    ]);
  });

  it('defines the book tab order in one typed configuration', () => {
    expect(DOMAIN_TAB_ORDER).toEqual([
      'INDEX',
      'CHARACTER',
      'RELATIONS',
      'CONCEPTS',
      'ASSOCIATIONS',
      'PLACES',
      'BOOK_EVENTS',
      'QUOTES',
      'PASSAGES',
      'GLOSARY',
      'NOTES',
      'QUESTIONS',
    ]);
  });

  it('orders configured tabs while omitting unavailable and custom tabs', () => {
    const sorted = sortDomainTabs([
      { name: 'QUOTES', index: 0, rows: [{ id: 'quote-1' }] },
      { name: 'ASSOCIATIONS', index: 1, rows: [] },
      { name: 'CHARACTER', index: 2, rows: [{ id: 'character-1' }] },
      { name: 'Custom Notes', index: 3, rows: [] },
      { name: 'INDEX', index: 4, rows: [] },
    ]);

    expect(sorted.map((sheet) => sheet.name)).toEqual([
      'INDEX',
      'CHARACTER',
      'ASSOCIATIONS',
      'QUOTES',
    ]);
    expect(sorted[0].rows).toEqual([]);
    expect(sorted[2].rows).toEqual([]);
  });

  it('omits custom tabs that are not in the configured order', () => {
    const sorted = sortDomainTabs([
      { name: 'Notes 2', index: 4 },
      { name: 'Notes 1', index: 2 },
      { name: 'CONCEPTS', index: 0 },
    ]);

    expect(sorted.map((sheet) => sheet.name)).toEqual(['CONCEPTS']);
  });
});
