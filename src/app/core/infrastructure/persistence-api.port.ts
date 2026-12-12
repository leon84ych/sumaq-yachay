import { InjectionToken } from '@angular/core';
export const PERSISTENCE_PAGE_SIZE = 50;

export interface ApiResponse<T> {
  status: string;
  message: string;
  email: string;
  role: string;
  data: T;
}

export interface PaginatedApiResponse<TRow> {
  sheetName: string;
  page: number;
  pageSize: number;
  totalRows: number;
  totalPages: number;
  rows: TRow[];
}

export interface BookInfoApiResponse {
  id: unknown;
  sheets: Array<{ id: string; index: number; count: number }>;
}

export interface SheetNamesApiResponse {
  sheets: Array<{ index: number; name: string }>;
}

export interface CreateDomainApiResponse {
  row: number;
  createdSheet: string;
  status: string;
}

export interface BookApiPort<TRaw = Record<string, unknown>> {
  getHealth(): Promise<string>;
  getBooks(
    page: number,
    pageSize: number,
  ): Promise<ApiResponse<PaginatedApiResponse<TRaw>>>;
  getBookItem(row: number, id: string): Promise<ApiResponse<TRaw>>;
  saveBook(
    id: string,
    row: number,
    rowData: Record<string, unknown>,
  ): Promise<ApiResponse<TRaw>>;
  cloneBook(sheetUrl: string): Promise<ApiResponse<unknown>>;
  cloneBookItem(sheetUrl: string): Promise<ApiResponse<TRaw>>;
  deleteBookItem(row: number, id: string): Promise<ApiResponse<string>>;
  getBookInfo(row: number): Promise<ApiResponse<BookInfoApiResponse>>;
  getSheetNames(row: number): Promise<ApiResponse<SheetNamesApiResponse>>;
}

export interface DomainApiPort<TRaw = Record<string, unknown>> {
  getSheetNames(row: number): Promise<ApiResponse<SheetNamesApiResponse>>;
  getDomainPaginated(
    bookRow: number,
    domain: string,
    page: number,
    pageSize: number | null,
  ): Promise<ApiResponse<PaginatedApiResponse<TRaw>>>;
  createDomain(
    row: number,
    domain: string,
    headers: string[],
  ): Promise<ApiResponse<CreateDomainApiResponse>>;
  deleteDomain(
    row: number,
    domain: string,
  ): Promise<ApiResponse<Record<string, unknown>>>;
  addDomainItem(
    row: number,
    bookId: string,
    domain: string,
    rowData: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<string>;
  updateDomainItem(
    row: number,
    bookId: string,
    domain: string,
    rowData: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<void>;
  deleteDomainItem(
    bookRow: number,
    bookId: string,
    domain: string,
    itemId: string,
    itemRow: number,
    signal?: AbortSignal,
  ): Promise<void>;
}

export const BOOK_API = new InjectionToken<BookApiPort<any>>('BOOK_API');
export const DOMAIN_API = new InjectionToken<DomainApiPort<any>>('DOMAIN_API');
