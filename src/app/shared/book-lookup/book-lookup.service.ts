import { Injectable } from '@angular/core';
import { BookLookupResult, GoogleBooksLookup, OpenLibraryLookup } from './book-lookup.models';
import { parseIsbn } from './isbn';

const OPEN_LIBRARY_URL =
  'https://openlibrary.org/api/books?bibkeys=ISBN:<isbn>&format=json&jscmd=data';
const GOOGLE_BOOKS_URL = 'https://www.googleapis.com/books/v1/volumes?q=isbn:<isbn>';
const OPEN_LIBRARY_SEARCH_URL =
  'https://openlibrary.org/search.json?isbn=<isbn>&fields=first_publish_year';
const LOOKUP_TIMEOUT_MS = 4_000;

@Injectable({ providedIn: 'root' })
export class BookLookupService {
  async lookup(value: unknown): Promise<BookLookupResult | null> {
    const isbn = parseIsbn(value);
    if (!isbn) return null;

    const [openLibrary, googleBooks, openLibraryFirstYear] = await Promise.all([
      this.fetchOpenLibrary(isbn.value),
      this.fetchGoogleBooks(isbn.value),
      this.fetchOpenLibraryFirstPublishedYear(isbn.value),
    ]);
    return mergeBookLookup(
      isbn.value,
      openLibrary
        ? {
            ...openLibrary,
            firstPublishedYear: openLibrary.firstPublishedYear ?? openLibraryFirstYear,
          }
        : openLibraryFirstYear
          ? ({
              title: '',
              subtitle: '',
              authors: '',
              publisher: '',
              language: '',
              description: '',
              rawCategories: [],
              workKey: '',
              coverUrl: '',
              firstPublishedYear: openLibraryFirstYear,
            } satisfies OpenLibraryLookup)
          : null,
      googleBooks,
    );
  }

  private async fetchOpenLibraryFirstPublishedYear(isbn: string): Promise<number | undefined> {
    const payload = await this.fetchJson<{ docs?: Array<Record<string, unknown>> }>(
      OPEN_LIBRARY_SEARCH_URL.replace('<isbn>', encodeURIComponent(isbn)),
    );
    const candidates = (payload?.docs ?? [])
      .map((doc) => year(doc['first_publish_year']))
      .filter((candidate): candidate is number => candidate !== undefined);
    return candidates.length ? Math.min(...candidates) : undefined;
  }

  private async fetchOpenLibrary(isbn: string): Promise<OpenLibraryLookup | null> {
    const payload = await this.fetchJson<Record<string, unknown>>(
      OPEN_LIBRARY_URL.replace('<isbn>', encodeURIComponent(isbn)),
    );
    if (!payload) return null;
    const entry = payload[`ISBN:${isbn}`] as Record<string, unknown> | undefined;
    if (!entry) return null;

    const works = array(entry['works']).map(record);
    const identifiers = record(entry['identifiers']);
    return {
      title: text(entry['title']),
      subtitle: text(entry['subtitle']),
      authors: array(entry['authors'])
        .map((item) => text(record(item)['name']))
        .filter(Boolean)
        .join(', '),
      publisher: array(entry['publishers'])
        .map((item) => text(record(item)['name']))
        .filter(Boolean)
        .join(', '),
      publishedYear: year(entry['publish_date']),
      firstPublishedYear: year(entry['first_publish_date'] ?? entry['first_publish_year']),
      pageCount: positiveInteger(entry['number_of_pages']),
      language:
        array(entry['languages'])
          .map((item) => language(text(record(item)['key'])))
          .filter(Boolean)[0] ?? '',
      description: description(entry['notes'] ?? entry['description']),
      rawCategories: array(entry['subjects'])
        .map((item) => text(record(item)['name']))
        .filter(Boolean),
      workKey:
        text(works[0]?.['key']) ||
        text(array(identifiers['openlibrary'] ?? identifiers['olid'])[0]),
      coverUrl: coverUrl(entry['cover']),
    };
  }

  private async fetchGoogleBooks(isbn: string): Promise<GoogleBooksLookup | null> {
    const payload = await this.fetchJson<{ items?: unknown[] }>(
      GOOGLE_BOOKS_URL.replace('<isbn>', encodeURIComponent(isbn)),
    );
    const item = payload?.items?.map(record)[0];
    const volume = record(item?.['volumeInfo']);
    if (!item || Object.keys(volume).length === 0) return null;
    return {
      title: text(volume['title']),
      subtitle: text(volume['subtitle']),
      authors: array(volume['authors']).map(text).filter(Boolean).join(', '),
      publisher: text(volume['publisher']),
      publishedYear: year(volume['publishedDate']),
      pageCount: positiveInteger(volume['pageCount']),
      language: language(text(volume['language'])),
      description: description(volume['description']),
      rawCategories: array(volume['categories']).map(text).filter(Boolean),
      coverUrl: coverUrl(volume['imageLinks']),
    };
  }

  private async fetchJson<T>(url: string): Promise<T | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function mergeBookLookup(
  isbn: string,
  openLibrary: OpenLibraryLookup | null,
  googleBooks: GoogleBooksLookup | null,
): BookLookupResult {
  const googleDescription = googleBooks?.description ?? '';
  const openDescription = openLibrary?.description ?? '';
  return {
    isbn,
    title: cleaner(openLibrary?.title, googleBooks?.title),
    subtitle: cleaner(openLibrary?.subtitle, googleBooks?.subtitle),
    authors: cleaner(openLibrary?.authors, googleBooks?.authors),
    publisher: cleaner(openLibrary?.publisher, googleBooks?.publisher),
    publishedYear: openLibrary?.publishedYear ?? googleBooks?.publishedYear,
    firstPublishedYear: openLibrary?.firstPublishedYear,
    pageCount: openLibrary?.pageCount ?? googleBooks?.pageCount,
    language: language(cleaner(openLibrary?.language, googleBooks?.language)),
    description:
      googleDescription.length >= openDescription.length ? googleDescription : openDescription,
    rawCategories: unique([
      ...(openLibrary?.rawCategories ?? []),
      ...(googleBooks?.rawCategories ?? []),
    ]),
    workKey: openLibrary?.workKey ?? '',
    coverUrl: cleaner(openLibrary?.coverUrl, googleBooks?.coverUrl),
    sources: {
      openLibrary: Boolean(openLibrary),
      googleBooks: Boolean(googleBooks),
    },
  };
}

function cleaner(...values: Array<string | undefined>): string {
  return (
    values
      .map((value) => text(value))
      .filter(Boolean)
      .sort((left, right) => {
        const leftScore = left.length * 10 + (left.includes('�') ? -1000 : 0);
        const rightScore = right.length * 10 + (right.includes('�') ? -1000 : 0);
        return rightScore - leftScore;
      })[0] ?? ''
  );
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function description(value: unknown): string {
  if (typeof value === 'string') return stripHtml(value);
  return stripHtml(text(record(value)['value']));
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function year(value: unknown): number | undefined {
  const match = text(value).match(/\d{4}/);
  return match ? Number(match[0]) : undefined;
}

function positiveInteger(value: unknown): number | undefined {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

function language(value: string): string {
  const code = value.replace('/languages/', '').toLowerCase();
  const names: Record<string, string> = {
    en: 'English',
    eng: 'English',
    es: 'Spanish',
    spa: 'Spanish',
    fr: 'French',
    fra: 'French',
    de: 'German',
    deu: 'German',
    pt: 'Portuguese',
    por: 'Portuguese',
  };
  return names[code] ?? (value.length <= 4 ? value.toUpperCase() : value);
}

function coverUrl(value: unknown): string {
  const source = record(value);
  return (
    [source['large'], source['medium'], source['thumbnail'], source['smallThumbnail']]
      .map(text)
      .find((url) => /^https?:\/\//i.test(url) && !url.includes('zoom=5')) ?? ''
  );
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}
