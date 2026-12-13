import { getDefaultHeadersForDomain } from '../../../features/catalog/book-detail/models/domain-sheet-config';

export const GOOGLE_MIME_FOLDER = 'application/vnd.google-apps.folder';
export const GOOGLE_MIME_SPREADSHEET = 'application/vnd.google-apps.spreadsheet';
export const DRIVE_APP = 'sumaq-yachay';
export const DRIVE_ROOT_NAME = 'Sumaq-Yachay';
export const DRIVE_BOOKS_NAME = 'Books';
export const CATALOG_FILE_NAME = 'catalogo';
export const CATALOG_SHEET_NAME = 'books';
export const BOOK_FILE_NAME = 'ficha';
export const META_SHEET_NAME = '_meta';
export const CURRENT_SCHEMA_VERSION = '1';
export const BASE_BOOK_DOMAIN = 'INDEX';

export const CATALOG_HEADERS = [
  'id',
  'isbn',
  'thema_primary',
  'thema_secondary',
  'raw_categories',
  'schema_ver',
  'book_folder_id',
  'book_sheet_id',
  'name',
  'subtitle',
  'author',
  'publisher',
  'language',
  'language2',
  'year',
  'firstPublishedYear',
  'country',
  'description',
  'work_key',
  'cover_url',
  'source',
  'studying',
  'page',
  'pages',
  'startDate',
  'endDate',
  'updatedAt',
  'count',
  'syncStatus',
] as const;

export const META_HEADERS = [
  'schema_ver',
  'bookId',
  'bookFolderId',
  'bookSheetId',
  'createdAt',
  'updatedAt',
] as const;

export function headersForDomain(domain: string): string[] {
  return [...getDefaultHeadersForDomain(domain)];
}

export function quoteSheetTitle(title: string): string {
  return `'${title.replaceAll("'", "''")}'`;
}
