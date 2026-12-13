export interface BookLookupResult {
  isbn: string;
  title: string;
  subtitle: string;
  authors: string;
  publisher: string;
  publishedYear?: number;
  firstPublishedYear?: number;
  pageCount?: number;
  language: string;
  description: string;
  rawCategories: string[];
  workKey: string;
  coverUrl: string;
  sources: {
    openLibrary: boolean;
    googleBooks: boolean;
  };
}

export interface OpenLibraryLookup {
  title: string;
  subtitle: string;
  authors: string;
  publisher: string;
  publishedYear?: number;
  firstPublishedYear?: number;
  pageCount?: number;
  language: string;
  description: string;
  rawCategories: string[];
  workKey: string;
  coverUrl: string;
}

export interface GoogleBooksLookup {
  title: string;
  subtitle: string;
  authors: string;
  publisher: string;
  publishedYear?: number;
  firstPublishedYear?: number;
  pageCount?: number;
  language: string;
  description: string;
  rawCategories: string[];
  coverUrl: string;
}

export interface BookLookupCacheEntry {
  isbn: string;
  result: BookLookupResult;
  cachedAt: number;
}
