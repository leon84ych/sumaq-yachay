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
import { BookRaw } from '../../../features/catalog/book/models/book-item.model';

interface BackendCatalogPage {
  rows?: BookRaw[];
  page?: number;
  pageSize?: number;
  totalItems?: number;
  totalRows?: number;
  totalPages?: number;
}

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
      this.http.get<ApiResponse<BackendCatalogPage> | BackendCatalogPage>(
        `${this.baseUrl}/api/v1/catalog`,
        {
          withCredentials: true,
          params: { page, pageSize },
        },
      ),
    );
    const data = this.unwrap(response);
    const rows = Array.isArray(data.rows) ? data.rows.map((row) => this.normalize(row)) : [];
    const totalRows = Number(data.totalRows ?? data.totalItems ?? rows.length);
    return this.success({
      sheetName: 'CATALOG',
      page: Number(data.page ?? page),
      pageSize: Number(data.pageSize ?? pageSize),
      totalRows,
      totalPages: Number(data.totalPages ?? Math.ceil(totalRows / Math.max(1, pageSize))),
      rows,
    });
  }

  async getBookItem(_row: number, id: string): Promise<ApiResponse<BookRaw>> {
    const response = await firstValueFrom(
      this.http.get<ApiResponse<BookRaw> | BookRaw>(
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
      this.http.request<ApiResponse<BookRaw> | BookRaw>(creating ? 'POST' : 'PUT', url, {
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
    const thema = rowData['thema'];
    return {
      ...rowData,
      thema: typeof thema === 'string' ? JSON.parse(thema) : thema,
    };
  }

  private normalize(raw: BookRaw): BookRaw {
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

  private unwrap<T extends object>(response: ApiResponse<T> | T): T {
    return 'data' in response ? (response.data as T) : response;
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
