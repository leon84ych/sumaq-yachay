import { BookRecord } from '../../../features/catalog/book/models/book-item.model';
import bookItems from '../../../../../public/sample/Books.json';
import { normalizeTagsFromArray } from '../../../shared/tag-picker/tag-picker.mapper';

const sampleBookItems = bookItems as Array<Partial<BookRecord>>;

export const LOCAL_SAMPLE_BOOKS: BookRecord[] = sampleBookItems.map((item, index) => ({
  id: item.id ?? `book-${index + 1}`,
  isbn: item.isbn?.trim() || '',
  thema: item.thema ?? { version: '1.7', mainSubject: '', additionalSubjects: [], qualifiers: [] },
  name: item.name ?? '',
  subtitle: item.subtitle?.trim() || '',
  author: item.author ?? '',
  publisher: item.publisher?.trim() || '',
  language: item.language?.trim() || 'English',
  language2: item.language2?.trim() || '',
  year: item.year,
  country: item.country?.trim().toUpperCase(),
  description: item.description,
  rawCategories: item.rawCategories ?? [],
  workKey: item.workKey?.trim() || '',
  coverUrl: item.coverUrl?.trim() || '',
  source: item.source,
  studying: item.studying ?? true,
  page: item.page ?? 0,
  pages: item.pages ?? 0,
  updatedAt: item.updatedAt ?? new Date().toISOString(),
  count: item.count ?? 0,
  row: index + 1,
  syncStatus: 'synced',
}));

export const LOCAL_SAMPLE_DOMAIN_TABLES: Record<string, string> = {
  INDEX: 'indexes',
  CONCEPTS: 'concepts',
  QUOTES: 'quotes',
  PASSAGES: 'passages',
  CHARACTER: 'characters',
  PLACES: 'places',
  BOOK_EVENTS: 'bookEvents',
  RELATIONS: 'relations',
  ASSOCIATIONS: 'associations',
  GLOSARY: 'glossary',
  NOTES: 'notes',
  QUESTIONS: 'questions',
};

type LocalSampleDomainData = Record<string, Record<string, unknown>[]>;

const EMPTY_LOCAL_SAMPLE_DOMAIN_DATA = Object.fromEntries(
  Object.keys(LOCAL_SAMPLE_DOMAIN_TABLES).map((domain) => [domain, []]),
) as LocalSampleDomainData;

const LOCAL_SAMPLE_DOMAIN_DATA_LOADERS: Record<
  string,
  () => Promise<{ default: LocalSampleDomainData }>
> = {
  'book-001': () => import('../../../../../public/sample/book-001.json'),
  'book-002': () => import('../../../../../public/sample/book-002.json'),
  'book-003': () => import('../../../../../public/sample/book-003.json'),
  'book-004': () => import('../../../../../public/sample/book-004.json'),
  'book-005': () => import('../../../../../public/sample/book-005.json'),
  'book-006': () => import('../../../../../public/sample/book-006.json'),
  'book-007': () => import('../../../../../public/sample/book-007.json'),
  'book-008': () => import('../../../../../public/sample/book-008.json'),
  'book-009': () => import('../../../../../public/sample/book-009.json'),
  'book-010': () => import('../../../../../public/sample/book-010.json'),
  'book-es-001': () => import('../../../../../public/sample/book-es-001.json'),
  'book-es-002': () => import('../../../../../public/sample/book-es-002.json'),
  'book-es-003': () => import('../../../../../public/sample/book-es-003.json'),
  'book-es-004': () => import('../../../../../public/sample/book-es-004.json'),
  'book-es-005': () => import('../../../../../public/sample/book-es-005.json'),
  'book-es-006': () => import('../../../../../public/sample/book-es-006.json'),
  'book-es-007': () => import('../../../../../public/sample/book-es-007.json'),
  'book-es-008': () => import('../../../../../public/sample/book-es-008.json'),
  'book-es-009': () => import('../../../../../public/sample/book-es-009.json'),
  'book-es-010': () => import('../../../../../public/sample/book-es-010.json'),
};

export async function getLocalSampleDomainData(bookId: string): Promise<LocalSampleDomainData> {
  const loadDomainData = LOCAL_SAMPLE_DOMAIN_DATA_LOADERS[bookId];
  if (!loadDomainData) {
    return EMPTY_LOCAL_SAMPLE_DOMAIN_DATA;
  }

  const module = await loadDomainData();
  const supportedDomainData = Object.fromEntries(
    Object.entries(module.default).filter(([domain]) => domain in LOCAL_SAMPLE_DOMAIN_TABLES),
  );
  return { ...EMPTY_LOCAL_SAMPLE_DOMAIN_DATA, ...supportedDomainData };
}

export function normalizeSampleDomainRow(row: Record<string, unknown>): Record<string, unknown> {
  const normalized = { ...row };
  delete normalized['feed'];
  normalized['tags'] = normalizeTagsFromArray(normalized['tags']);
  normalized['syncStatus'] = 'synced';
  if (!normalized['contributor'] || normalized['contributor'] === 'Local Sample Data') {
    normalized['contributor'] = 'leon84ych';
  }

  for (const field of ['synonyms', 'antonyms']) {
    if (Array.isArray(normalized[field])) {
      normalized[field] = normalized[field]
        .map((value) => String(value).trim())
        .filter(Boolean)
        .join(', ');
    }
  }

  return normalized;
}
