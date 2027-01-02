import { SyncStatus } from '../../../domain/shared/model/domain-shared-model';

export type SyncState = 'synced' | 'pending' | 'error';
export const THEMA_VERSION = '1.7' as const;
export const THEMA_STANDARD_URL = 'https://www.editeur.org/151/Thema-current-version-1.7/';

export interface BookThema {
  version: typeof THEMA_VERSION;
  mainSubject: string;
  additionalSubjects: string[];
  qualifiers: string[];
}

export function normalizeBookIsbn(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  throw new TypeError('Invalid book ISBN: expected a string or number');
}

export function normalizeBookYear(value: unknown): number | undefined {
  if (value == null || value === '') return undefined;
  const year = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(year) && year > 0 && year <= 9999 ? year : undefined;
}

export function normalizeThema(value: unknown): BookThema {
  if (!value) {
    return { version: THEMA_VERSION, mainSubject: '', additionalSubjects: [], qualifiers: [] };
  }
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new TypeError('Invalid Thema classification JSON');
    }
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new TypeError('Invalid Thema classification');
  }
  const compact = parsed as Record<string, unknown>;
  const version = compact['version'] ?? compact['v'];
  if (version !== THEMA_VERSION)
    throw new TypeError(`Unsupported Thema version: ${String(version)}`);
  const mainSubject = String(compact['mainSubject'] ?? compact['m'] ?? '')
    .trim()
    .toUpperCase();
  const additionalSubjects = normalizeCodeArray(
    compact['additionalSubjects'] ?? compact['a'],
  ).filter((code) => code !== mainSubject);
  const qualifiers = normalizeCodeArray(compact['qualifiers'] ?? compact['q']);
  return { version: THEMA_VERSION, mainSubject, additionalSubjects, qualifiers };
}

export function getBookThema(book: Pick<BookRecord, 'thema'> | Record<string, unknown>): BookThema {
  return normalizeThema(book['thema']);
}

export function serializeThema(value: BookThema): string {
  return JSON.stringify({
    v: value.version,
    m: value.mainSubject,
    ...(value.additionalSubjects.length ? { a: value.additionalSubjects } : {}),
    ...(value.qualifiers.length ? { q: value.qualifiers } : {}),
  });
}

function normalizeCodeArray(value: unknown): string[] {
  return Array.isArray(value)
    ? [
        ...new Set(
          value
            .filter((code): code is string => typeof code === 'string')
            .map((code) => code.trim().toUpperCase())
            .filter(Boolean),
        ),
      ]
    : [];
}

/**
 * Specific model for book with Drive Google Sheets integration
 */

export interface BookRaw extends Record<string, unknown> {
  id: string; // Permanent unique catalog ID; cannot be changed
  isbn?: string | number | null; // Sheets may return a numeric ISBN
  thema?: string | BookThema | null; // Compact JSON or structured Thema value
  name: string; // Human-readable title
  subtitle?: string; // Optional subtitle supplied by lookup
  author: string; // Entity schema author
  publisher?: string; // Optional publisher supplied by lookup
  language: string; // Primary language of the book
  language2?: string; // Optional secondary language of the book
  year?: number | string | null; // Sheets may return a numeric year
  firstPublishedYear?: number | string | null; // First publication year of the work
  country?: string; // Optional country of publication
  description?: string; // Optional context
  rawCategories?: string[]; // Provider categories used for Thema suggestions
  workKey?: string; // Open Library work identifier
  coverUrl?: string; // Third-party cover URL hint
  source?: string; // Optional source URL
  studying: boolean; // Whether the book participates in Learn and Quiz
  page: number; // Last page read; updated manually by the user
  pages: number; // Total number of pages in the book
  startDate?: string; // Optional reading start date in ISO-8601 format
  endDate?: string; // Optional reading end date in ISO-8601 format
  updatedAt: string; // ISO-8601 timestamp
  count?: number; // Cached count of related items; not authoritative
  syncStatus?: string; // Local sync tracking flag
  row: number; // Row number in Master Index (1-based, for display only)
}

/**
 * Tuple representing the values of a book row to be sent to Drive
 */
export type BookRawValues = [
  string, //id
  string, //isbn
  string, //thema JSON
  string, //name
  string, //author
  string, //language
  string, //language2
  number | '', //year
  number | '', //firstPublishedYear
  string, //country
  string, //description
  string, //source
  boolean, //studying
  number, //page
  number, //pages
  string, //startDate
  string, //endDate
  string, //updatedAt
  number, //count
  string, //syncStatus
];

/**
 * Specific record model for book
 */
export interface BookRecord {
  id: string; // Permanent unique catalog ID; cannot be changed
  externalId?: string;
  version?: number;
  score?: number;
  isbn: string; // ISBN of the book
  thema: BookThema; // Thema 1.7 classification
  name: string; // Human-readable title
  subtitle?: string; // Optional subtitle supplied by lookup
  author: string; // Entity schema author
  publisher?: string; // Optional publisher supplied by lookup
  language: string; // Primary language of the book
  language2?: string; // Optional secondary language of the book
  year?: number; // Optional publication year
  firstPublishedYear?: number; // Optional first publication year of the work
  country?: string; // ISO 3166-1 alpha-3 country code
  description?: string; // Optional context
  rawCategories?: string[]; // Provider categories used for Thema suggestions
  workKey?: string; // Open Library work identifier
  coverUrl?: string; // Third-party cover URL hint
  source?: string; // Optional source URL
  studying: boolean; // Whether the book participates in Learn and Quiz
  page: number; // Last page read; updated manually by the user
  pages: number; // Total number of pages in the book
  updatedAt: string; // ISO-8601 timestamp
  count?: number; // Cached count of related items; not authoritative
  syncStatus?: SyncStatus; // Local sync tracking flag
  row: number; // Row number in Master Index (1-based, for display only)
  startDate?: string; // Optional start date of reading in ISO-8601 format
  endDate?: string; // Optional end date of reading in ISO-8601 format
}
