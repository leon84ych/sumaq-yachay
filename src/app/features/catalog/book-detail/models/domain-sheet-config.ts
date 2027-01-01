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
  | 'NOTES'
  | 'QUESTIONS';

export interface DomainDefinition {
  headers: readonly string[];
}

export const FEED_STATE_HEADERS = [
  'affinity',
  'forgotten',
  'recalled',
  'interval',
  'easeFactor',
  'complexity',
  'lastSeen',
  'lastReview',
] as const;

export const FEED_DOMAINS = new Set<DomainName>([
  'CONCEPTS',
  'QUOTES',
  'PASSAGES',
  'CHARACTER',
  'PLACES',
  'BOOK_EVENTS',
  'RELATIONS',
  'ASSOCIATIONS',
  'GLOSARY',
]);

export function isFeedDomain(domain: string): boolean {
  return FEED_DOMAINS.has(domain.toUpperCase() as DomainName);
}

export const DOMAIN_DEFINITIONS: Record<DomainName, DomainDefinition> = {
  INDEX: {
    headers: [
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
    ],
  },
  CONCEPTS: {
    headers: [
      'id',
      'term',
      'definition',
      'category',
      'page',
      'tags',
      'syncStatus',
      'book',
      'author',
      'created',
      'updated',
    ],
  },
  QUOTES: {
    headers: [
      'id',
      'title',
      'quote',
      'analysis',
      'author',
      'page',
      'tags',
      'syncStatus',
      'book',
      'created',
      'updated',
    ],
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
      'created',
      'updated',
    ],
  },
  CHARACTER: {
    headers: [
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
      'page',
      'tags',
      'contributor',
      'syncStatus',
      'book',
      'author',
      'created',
      'updated',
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
      'created',
      'updated',
      // Added last so existing sheets keep their column order.
      'followsEventIds',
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
      'created',
      'updated',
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
      'created',
      'updated',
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
    ],
  },
  NOTES: {
    headers: [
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
      'created',
      'updated',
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
  'NOTES',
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
  return sheets
    .filter((sheet) => DOMAIN_TAB_ORDER_INDEX.has(sheet.name.toUpperCase()))
    .sort((a, b) => {
      const aOrder = DOMAIN_TAB_ORDER_INDEX.get(a.name.toUpperCase());
      const bOrder = DOMAIN_TAB_ORDER_INDEX.get(b.name.toUpperCase());

      if (aOrder !== undefined && bOrder !== undefined) {
        return aOrder - bOrder || a.index - b.index;
      }
      return a.index - b.index;
    });
}

export const ALL_AVAILABLE_DOMAINS = Object.keys(DOMAIN_DEFINITIONS) as DomainName[];

export function getDefaultHeadersForDomain(domain: string): readonly string[] {
  if (domain.toUpperCase() === QUIZ_HISTORY_DOMAIN) return QUIZ_HISTORY_HEADERS;
  const normalizedDomain = domain.toUpperCase() as DomainName;
  const base = DOMAIN_DEFINITIONS[normalizedDomain]?.headers ?? ['id', 'tag', 'syncStatus'];
  return FEED_DOMAINS.has(normalizedDomain) ? [...base, ...FEED_STATE_HEADERS] : base;
}

export const QUIZ_HISTORY_DOMAIN = 'QUIZ_HISTORY';
export const QUIZ_HISTORY_HEADERS = [
  'id',
  'sessionId',
  'batchId',
  'bookId',
  'bookName',
  'bookAuthor',
  'startedAt',
  'completedAt',
  'updatedAt',
  'status',
  'questions',
  'attempts',
] as const;
