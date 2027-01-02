import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ApiResponse,
  BookApiPort,
  BookInfoApiResponse,
  PaginatedApiResponse,
  PERSISTENCE_PAGE_SIZE,
  SheetNamesApiResponse,
} from '../persistence-api.port';
import { BookRaw, normalizeThema } from '../../../features/catalog/book/models/book-item.model';

interface BackendCatalogPage {
  items: BookRaw[];
  currentPage: number;
  totalItems: number;
  totalPages: number;
}

interface BackendResponse<T> {
  status: string;
  data: T;
}

const BOOK_FIELDS = [
  'id',
  'externalId',
  'isbn',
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
  'page',
  'pages',
  'startDate',
  'endDate',
  'source',
  'rawCategories',
  'workKey',
  'coverUrl',
  'studying',
  'count',
  'score',
] as const;
const OPTIONAL_FORMATTED_FIELDS = new Set([
  'year',
  'firstPublishedYear',
  'country',
  'startDate',
  'endDate',
  'coverUrl',
  'score',
]);
const NUMBER_FIELDS = new Set(['year', 'firstPublishedYear', 'page', 'pages', 'count', 'score']);

@Injectable({ providedIn: 'root' })
export class BeBookApiService implements BookApiPort<BookRaw> {
  private readonly http = inject(HttpClient);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly baseUrl = environment.backendApiUrl.replace(/\/+$/, '');

  async getHealth(): Promise<string> {
    await firstValueFrom(
      this.http.get(`${this.baseUrl}/api/v1/catalog`, {
        withCredentials: true,
        params: { page: 1, pageSize: 1 },
      }),
    );
    return 'Operational';
  }

  async getBooks(
    page: number,
    pageSize: number,
  ): Promise<ApiResponse<PaginatedApiResponse<BookRaw>>> {
    const response = await firstValueFrom(
      this.http.get<BackendResponse<BackendCatalogPage>>(`${this.baseUrl}/api/v1/catalog`, {
        withCredentials: true,
        params: { page, pageSize },
      }),
    );
    const data = this.unwrap(response);
    if (
      !Array.isArray(data.items) ||
      !Number.isInteger(data.currentPage) ||
      data.currentPage < 1 ||
      !Number.isInteger(data.totalItems) ||
      data.totalItems < 0 ||
      !Number.isInteger(data.totalPages) ||
      data.totalPages < 0
    ) {
      throw new Error('Invalid backend catalog pagination response.');
    }
    const rows = data.items.map((row) => this.normalize(row));
    return this.success({
      sheetName: 'CATALOG',
      page: data.currentPage,
      pageSize,
      totalRows: data.totalItems,
      totalPages: data.totalPages,
      rows,
    });
  }

  async getBookItem(_row: number, id: string): Promise<ApiResponse<BookRaw>> {
    const response = await firstValueFrom(
      this.http.get<BackendResponse<BookRaw>>(
        `${this.baseUrl}/api/v1/catalog/${encodeURIComponent(id)}`,
        { withCredentials: true },
      ),
    );
    return this.success(this.normalize(this.unwrap(response)));
  }

  async saveBook(
    id: string,
    row: number,
    rowData: Record<string, unknown>,
  ): Promise<ApiResponse<BookRaw>> {
    const creating = row <= 0;
    const url = creating
      ? `${this.baseUrl}/api/v1/catalog`
      : `${this.baseUrl}/api/v1/catalog/${encodeURIComponent(id)}`;
    const request = this.serialize(rowData);
    const response = await firstValueFrom(
      this.http.request<BackendResponse<BookRaw>>(creating ? 'POST' : 'PUT', url, {
        body: request,
        withCredentials: true,
        headers: this.csrfHeaders(),
      }),
    );
    return this.success(this.normalize(this.unwrap(response)));
  }

  async deleteBookItem(_row: number, id: string): Promise<ApiResponse<string>> {
    await firstValueFrom(
      this.http.delete<void>(`${this.baseUrl}/api/v1/catalog/${encodeURIComponent(id)}`, {
        withCredentials: true,
        headers: this.csrfHeaders(),
      }),
    );
    return this.success(id);
  }

  async getBookInfo(row: number): Promise<ApiResponse<BookInfoApiResponse>> {
    const book = await this.findByRow(row);
    return this.success({ id: book, sheets: [] });
  }

  async getSheetNames(_row: number): Promise<ApiResponse<SheetNamesApiResponse>> {
    return this.success({ sheets: [] });
  }

  private async findByRow(row: number): Promise<BookRaw> {
    for (let page = 1; ; page++) {
      const response = await this.getBooks(page, PERSISTENCE_PAGE_SIZE);
      const book = response.data.rows.find((item) => Number(item['row']) === row);
      if (book) return book;
      if (page >= response.data.totalPages) break;
    }
    throw new Error(`Catalog row ${row} was not found.`);
  }

  private serialize(rowData: Record<string, unknown>): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const key of BOOK_FIELDS) {
      const value = rowData[key];
      if (
        value === undefined ||
        (OPTIONAL_FORMATTED_FIELDS.has(key) && (value === '' || value === null))
      ) {
        continue;
      }
      if (NUMBER_FIELDS.has(key)) {
        if (
          (typeof value !== 'string' && typeof value !== 'number') ||
          (typeof value === 'string' && !value.trim())
        ) {
          throw new Error(`Invalid catalog number: ${key}`);
        }
        const number = Number(value);
        if (!Number.isInteger(number)) throw new Error(`Invalid catalog number: ${key}`);
        result[key] = number;
      } else {
        result[key] = value;
      }
    }
    if (rowData['thema'] != null) result['thema'] = normalizeThema(rowData['thema']);
    return result;
  }

  normalize(raw: BookRaw): BookRaw {
    return {
      ...raw,
      id: String(raw.id ?? raw['externalId'] ?? ''),
      row: Number(raw.row ?? raw['rowNumber'] ?? 0),
      isbn: raw.isbn ?? '',
      thema: raw.thema ?? {
        version: '1.7',
        mainSubject: '',
        additionalSubjects: [],
        qualifiers: [],
      },
      language: String(raw.language ?? ''),
      language2: String(raw.language2 ?? raw['secondaryLanguage'] ?? ''),
      page: Number(raw.page ?? raw['currentPage'] ?? 0),
      pages: Number(raw.pages ?? raw['pageCount'] ?? 0),
      count: Number(raw.count ?? raw['entryCount'] ?? 0),
      startDate: String(raw.startDate ?? '') || undefined,
      endDate: String(raw.endDate ?? '') || undefined,
      syncStatus: 'synced',
      updatedAt: String(raw.updatedAt ?? new Date().toISOString()),
    };
  }

  private unwrap<T>(response: BackendResponse<T>): T {
    if (!response || response.status !== 'success' || response.data == null) {
      throw new Error('Invalid backend catalog response.');
    }
    return response.data;
  }

  private success<T>(data: T): ApiResponse<T> {
    return {
      status: 'success',
      message: '',
      email: '',
      role: 'user',
      data,
    };
  }

  private csrfHeaders(): HttpHeaders {
    const csrf = this.cookie('XSRF-TOKEN');
    return csrf ? new HttpHeaders({ 'X-XSRF-TOKEN': csrf }) : new HttpHeaders();
  }

  private cookie(name: string): string | null {
    const encodedName = `${encodeURIComponent(name)}=`;
    const match = this.window?.document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(encodedName));
    return match ? decodeURIComponent(match.slice(encodedName.length)) : null;
  }
}
