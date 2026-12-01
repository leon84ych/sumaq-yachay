export type DomainName =
  | 'INDEX'
  | 'CONCEPTS'
  | 'QUOTES'
  | 'PASSAGES'
  | 'CHARACTER'
  | 'PLACES'
  | 'BOOK_EVENTS'
  | 'RELATIONS'
  | 'ASSOCIATIONS'
  | 'GLOSARY'
  | 'QUESTIONS';

export interface DomainDefinition {
  headers: readonly string[];
}

export const DOMAIN_DEFINITIONS: Record<DomainName, DomainDefinition> = {
  INDEX: {
    headers: ['id', 'chapter', 'theme', 'subtheme', 'tags', 'syncStatus', 'book', 'author'],
  },
  CONCEPTS: {
    headers: ['id', 'term', 'definition', 'category', 'source', 'page', 'tags', 'syncStatus', 'book', 'author'],
  },
  QUOTES: {
    headers: ['id', 'quote', 'analysis', 'author', 'page', 'tags', 'syncStatus', 'book'],
  },
  PASSAGES: {
    headers: [
      'id',
      'title',
      'passageText',
      'book',
      'author',
      'page',
      'tags',
      'contributor',
      'syncStatus',
    ],
  },
  CHARACTER: {
    headers: [
      'id',
      'name',
      'role',
      'nature',
      'description',
      'archetype',
      'color',
      'source',
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'book',
      'author',
    ],
  },
  PLACES: {
    headers: [
      'id',
      'name',
      'type',
      'nature',
      'coordinates',
      'color',
      'description',
      'source',
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'book',
      'author',
    ],
  },
  BOOK_EVENTS: {
    headers: [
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
    ],
  },
  RELATIONS: {
    headers: [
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
    ],
  },
  ASSOCIATIONS: {
    headers: [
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
    ],
  },
  GLOSARY: {
    headers: [
      'id',
      'term',
      'language',
      'definition',
      'partOfSpeech',
      'etymology',
      'synonyms',
      'contextSentence',
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'book',
      'author',
    ],
  },
  QUESTIONS: {
    headers: [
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
    ],
  },
};

export const DOMAIN_TAB_ORDER: readonly DomainName[] = [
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
  'QUESTIONS',
];

const DOMAIN_TAB_ORDER_INDEX = new Map<string, number>(
  DOMAIN_TAB_ORDER.map((domain, index) => [domain, index]),
);

interface SheetTabOrder {
  name: string;
  index: number;
}

export function sortDomainTabs<T extends SheetTabOrder>(sheets: readonly T[]): T[] {
  return [...sheets].sort((a, b) => {
    const aOrder = DOMAIN_TAB_ORDER_INDEX.get(a.name.toUpperCase());
    const bOrder = DOMAIN_TAB_ORDER_INDEX.get(b.name.toUpperCase());

    if (aOrder !== undefined && bOrder !== undefined) {
      return aOrder - bOrder || a.index - b.index;
    }
    if (aOrder !== undefined) {
      return -1;
    }
    if (bOrder !== undefined) {
      return 1;
    }

    return a.index - b.index;
  });
}

export const ALL_AVAILABLE_DOMAINS = Object.keys(DOMAIN_DEFINITIONS) as DomainName[];

export function getDefaultHeadersForDomain(domain: string): readonly string[] {
  const normalizedDomain = domain.toUpperCase() as DomainName;
  return DOMAIN_DEFINITIONS[normalizedDomain]?.headers ?? ['id', 'tag', 'syncStatus'];
}
