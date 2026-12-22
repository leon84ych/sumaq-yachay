import { inject, Injectable } from '@angular/core';
import { BookRaw, THEMA_VERSION } from '../../../features/catalog/book/models/book-item.model';
import { parseSyncStatus } from '../persistence-mappers';
import { BookInfoRaw, PaginatedPersistenceResponse, SheetNamesRaw } from '../persistence-models';
import { GoogleApiClientService } from './google-api-client.service';
import { GoogleDriveBootstrapService } from './google-drive-bootstrap.service';
import {
  CATALOG_HEADERS,
  CATALOG_SHEET_NAME,
  CURRENT_SCHEMA_VERSION,
  META_SHEET_NAME,
  quoteSheetTitle,
} from './google-drive-schema';
import { GoogleBatchGetResponse, GoogleSpreadsheet, GoogleValueRange } from './google-drive-models';
import { ApiResponse, BookApiPort } from '../persistence-api.port';

interface CatalogRow {
  row: number;
  values: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class GoogleDriveBookApiService<TRaw = BookRaw> implements BookApiPort<TRaw> {
  private readonly api = inject(GoogleApiClientService);
  private readonly bootstrap = inject(GoogleDriveBootstrapService);

  async getHealth(): Promise<string> {
    await this.bootstrap.ensureLayout();
    return 'Operational';
  }

  async getBooks(
    page: number,
    pageSize: number,
  ): Promise<ApiResponse<PaginatedPersistenceResponse<TRaw>>> {
    const layout = await this.bootstrap.ensureLayout();
    const rows = await this.readCatalogRows(layout.catalogSpreadsheetId);
    const start = Math.max(0, (page - 1) * pageSize);
    return this.success({
      sheetName: CATALOG_SHEET_NAME,
      page,
      pageSize,
      totalRows: rows.length,
      totalPages: Math.ceil(rows.length / pageSize),
      rows: rows.slice(start, start + pageSize).map((row) => row.values as TRaw),
    });
  }

  async getBookItem(_row: number, id: string): Promise<ApiResponse<TRaw>> {
    const layout = await this.bootstrap.ensureLayout();
    const row = await this.findCatalogRow(layout.catalogSpreadsheetId, id);
    if (!row) throw new Error(`Book "${id}" was not found in the catalog.`);
    return this.success(row.values as TRaw);
  }

  async saveBook(
    id: string,
    _cachedRow: number,
    rowData: Record<string, unknown>,
  ): Promise<ApiResponse<TRaw>> {
    const layout = await this.bootstrap.ensureLayout();
    const { rows, headers } = await this.readCatalogTable(layout.catalogSpreadsheetId);
    const existing = rows.find((row) => String(row.values['id']) === id);
    const storage = existing
      ? {
          folderId: String(existing.values['book_folder_id'] ?? ''),
          spreadsheetId: String(existing.values['book_sheet_id'] ?? ''),
        }
      : await this.bootstrap.ensureBookStorage(id);
    const ensuredHeaders =
      existing && this.hasRequiredCatalogHeaders(headers)
        ? headers
        : await this.ensureCatalogHeaders(layout.catalogSpreadsheetId, headers);
    const values = this.catalogValues(
      rowData,
      storage.folderId,
      storage.spreadsheetId,
      ensuredHeaders,
    );
    const targetRow = existing?.row ?? rows.length + 2;
    const range = `${quoteSheetTitle(CATALOG_SHEET_NAME)}!A${targetRow}:${this.columnLetter(values.length)}${targetRow}`;

    await this.api.sheets(
      layout.catalogSpreadsheetId,
      `/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ range, values: [values] }),
      },
    );
    const raw = this.valuesToBook(values, targetRow, ensuredHeaders);
    return this.success(raw as TRaw);
  }

  async deleteBookItem(_row: number, id: string): Promise<ApiResponse<string>> {
    const layout = await this.bootstrap.ensureLayout();
    const catalogRow = await this.findCatalogRow(layout.catalogSpreadsheetId, id);
    if (!catalogRow) throw new Error(`Book "${id}" was not found in the catalog.`);

    const folderId = String(catalogRow.values['book_folder_id'] ?? '');
    await Promise.all([
      this.deleteCatalogRow(layout.catalogSpreadsheetId, layout.catalogSheetId, catalogRow.row),
      folderId
        ? this.api.drive(`/files/${encodeURIComponent(folderId)}`, { method: 'DELETE' })
        : Promise.resolve(),
    ]);
    return this.success(id);
  }

  async getBookInfo(row: number): Promise<ApiResponse<BookInfoRaw>> {
    const layout = await this.bootstrap.ensureLayout();
    const catalogRow = (await this.readCatalogRows(layout.catalogSpreadsheetId)).find(
      (item) => item.row === row,
    );
    if (!catalogRow) throw new Error(`Catalog row ${row} was not found.`);
    const bookSheetId = String(catalogRow.values['book_sheet_id'] ?? '');
    if (!bookSheetId) return this.success({ id: {} as BookRaw, sheets: [] });
    await this.migrateMetaIfNeeded(
      bookSheetId,
      String(catalogRow.values['id'] ?? ''),
      String(catalogRow.values['book_folder_id'] ?? ''),
    );

    const spreadsheet = await this.api.sheets<GoogleSpreadsheet>(bookSheetId, '');
    const sheets = (spreadsheet.sheets ?? []).filter(
      (sheet) => sheet.properties.title !== META_SHEET_NAME,
    );
    const ranges = [
      `${quoteSheetTitle(META_SHEET_NAME)}!A:Z`,
      ...sheets.map((sheet) => `${quoteSheetTitle(sheet.properties.title)}!A:A`),
    ];
    const params = new URLSearchParams();
    for (const range of ranges) params.append('ranges', range);
    const batch = await this.api.sheets<GoogleBatchGetResponse>(
      bookSheetId,
      `/values:batchGet?${params.toString()}`,
    );
    const rangeValues = batch.valueRanges ?? [];
    const meta = this.sheetRecord(rangeValues[0]);
    const data = catalogRow.values as BookRaw;
    const info: BookInfoRaw = {
      id: {
        ...data,
        ...meta,
        row,
      } as BookRaw,
      sheets: sheets.map((sheet, index) => ({
        id: sheet.properties.title,
        index: sheet.properties.index ?? index,
        count: Math.max(0, (rangeValues[index + 1]?.values?.length ?? 1) - 1),
      })),
    };
    return this.success(info);
  }

  async getSheetNames(row: number): Promise<ApiResponse<SheetNamesRaw>> {
    const response = await this.getBookInfo(row);
    return this.success({
      sheets: response.data.sheets.map((sheet, index) => ({
        name: sheet.id,
        index: sheet.index ?? index,
      })),
    });
  }

  private async readCatalogRows(spreadsheetId: string): Promise<CatalogRow[]> {
    return (await this.readCatalogTable(spreadsheetId)).rows;
  }

  private async readCatalogTable(
    spreadsheetId: string,
  ): Promise<{ headers: string[]; rows: CatalogRow[] }> {
    const range = `${quoteSheetTitle(CATALOG_SHEET_NAME)}!A:ZZ`;
    const response = await this.api.sheets<GoogleValueRange>(
      spreadsheetId,
      `/values/${encodeURIComponent(range)}`,
    );
    const values = response.values ?? [];
    if (values.length <= 1) return { headers: values[0]?.map(String) ?? [], rows: [] };
    const headers = values[0].map(String);
    return {
      headers,
      rows: values.slice(1).flatMap((row, index) => {
        if (!String(row[0] ?? '').trim()) return [];
        const record = this.recordFromValues(headers, row);
        return [{ row: index + 2, values: this.valuesToBookRecord(record, index + 2) }];
      }),
    };
  }

  private catalogValues(
    rowData: Record<string, unknown>,
    folderId: string,
    spreadsheetId: string,
    headers: string[],
  ): unknown[] {
    const thema = this.parseThema(rowData['thema']);
    const rawCategories = this.parseRawCategories(
      rowData['rawCategories'] ?? rowData['raw_categories'],
    );
    const values: Record<string, unknown> = {
      ...rowData,
      thema_primary: thema.mainSubject,
      thema_secondary: JSON.stringify(thema.additionalSubjects.slice(0, 2)),
      raw_categories: JSON.stringify(rawCategories),
      schema_ver: CURRENT_SCHEMA_VERSION,
      syncStatus: 'synced',
      work_key: rowData['workKey'] ?? rowData['work_key'] ?? '',
      cover_url: rowData['coverUrl'] ?? rowData['cover_url'] ?? '',
      book_folder_id: folderId,
      book_sheet_id: spreadsheetId,
    };
    return headers.map((header) => values[header] ?? '');
  }

  private valuesToBook(values: unknown[], row: number, headers: string[]): BookRaw {
    return this.valuesToBookRecord(this.recordFromValues(headers, values), row);
  }

  private valuesToBookRecord(record: Record<string, unknown>, row: number): BookRaw {
    const rawCategories = this.parseCategories(record['raw_categories']);
    const subject = String(
      record['thema_primary'] ?? rawCategories.subject ?? record['subject'] ?? '',
    );
    const secondary = this.stringArrayFromJson(record['thema_secondary']);
    const topic = String(rawCategories.topic ?? secondary[0] ?? record['topic'] ?? '');
    return {
      ...record,
      id: String(record['id'] ?? ''),
      isbn: String(record['isbn'] ?? ''),
      thema: {
        version: THEMA_VERSION,
        mainSubject: subject,
        additionalSubjects: secondary,
        qualifiers: [],
      },
      subject,
      topic,
      name: String(record['name'] ?? ''),
      author: String(record['author'] ?? ''),
      language: String(record['language'] ?? ''),
      language2: String(record['language2'] ?? ''),
      row,
      description: String(record['description'] ?? ''),
      year: Number(record['year'] ?? 0) || undefined,
      firstPublishedYear: Number(record['firstPublishedYear'] ?? 0) || undefined,
      source: String(record['source'] ?? ''),
      studying: this.boolean(record['studying']),
      updatedAt: String(record['updatedAt'] ?? ''),
      page: Number(record['page'] ?? 0),
      pages: Number(record['pages'] ?? 0),
      startDate: String(record['startDate'] ?? record['start_date'] ?? ''),
      endDate: String(record['endDate'] ?? record['end_date'] ?? ''),
      count: Number(record['count'] ?? 0),
      syncStatus: String(record['syncStatus'] ?? 'synced'),
      rawCategories: this.parseRawCategories(record['raw_categories']),
      workKey: String(record['work_key'] ?? ''),
      coverUrl: String(record['cover_url'] ?? ''),
    } as unknown as BookRaw;
  }

  private parseCategories(value: unknown): { subject: string; topic: string } {
    if (typeof value !== 'string' || !value.trim()) return { subject: '', topic: '' };
    try {
      const parsed = JSON.parse(value) as Record<string, unknown>;
      if (Array.isArray(parsed)) return { subject: '', topic: '' };
      return {
        subject: String(parsed['subject'] ?? ''),
        topic: String(parsed['topic'] ?? ''),
      };
    } catch {
      return { subject: '', topic: '' };
    }
  }

  private async ensureCatalogHeaders(
    spreadsheetId: string,
    knownHeaders?: string[],
  ): Promise<string[]> {
    const range = `${quoteSheetTitle(CATALOG_SHEET_NAME)}!1:1`;
    const existing =
      knownHeaders ??
      (
        await this.api.sheets<GoogleValueRange>(
          spreadsheetId,
          `/values/${encodeURIComponent(range)}`,
        )
      ).values?.[0]?.map(String) ??
      [];
    const headers = [...new Set([...existing, ...CATALOG_HEADERS])];
    if (headers.length !== existing.length) {
      await this.api.sheets(
        spreadsheetId,
        `/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ range, values: [headers] }),
        },
      );
    }
    return headers;
  }

  private hasRequiredCatalogHeaders(headers: readonly string[]): boolean {
    return CATALOG_HEADERS.every((header) => headers.includes(header));
  }

  private parseThema(value: unknown): {
    mainSubject: string;
    additionalSubjects: string[];
  } {
    let parsed = value;
    if (typeof parsed === 'string' && parsed.trim()) {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        parsed = {};
      }
    }
    const thema = parsed as Record<string, unknown>;
    return {
      mainSubject: String(thema?.['mainSubject'] ?? thema?.['m'] ?? '')
        .trim()
        .toUpperCase(),
      additionalSubjects: (Array.isArray(thema?.['additionalSubjects'])
        ? thema['additionalSubjects']
        : Array.isArray(thema?.['a'])
          ? thema['a']
          : []
      )
        .map(String)
        .map((code) => code.trim().toUpperCase())
        .filter(Boolean),
    };
  }

  private parseRawCategories(value: unknown): string[] {
    if (Array.isArray(value)) return value.map(String).filter(Boolean);
    if (typeof value !== 'string' || !value.trim()) return [];
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
      if (typeof parsed === 'object' && parsed !== null) {
        return Object.values(parsed as Record<string, unknown>).filter(
          (entry): entry is string => typeof entry === 'string' && !!entry.trim(),
        );
      }
      return [];
    } catch {
      return value
        .split(/[|,;]/)
        .map((entry) => entry.trim())
        .filter(Boolean);
    }
  }

  private async findCatalogRow(spreadsheetId: string, id: string): Promise<CatalogRow | undefined> {
    return (await this.readCatalogRows(spreadsheetId)).find(
      (row) => String(row.values['id']) === id,
    );
  }

  private async deleteCatalogRow(
    spreadsheetId: string,
    sheetId: number,
    row: number,
  ): Promise<void> {
    await this.api.sheets(spreadsheetId, ':batchUpdate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: { sheetId, dimension: 'ROWS', startIndex: row - 1, endIndex: row },
            },
          },
        ],
      }),
    });
  }

  private async migrateMetaIfNeeded(
    spreadsheetId: string,
    bookId: string,
    folderId: string,
  ): Promise<void> {
    const meta = await this.api.sheets<GoogleValueRange>(
      spreadsheetId,
      `/values/${encodeURIComponent(`${quoteSheetTitle(META_SHEET_NAME)}!A1:F2`)}`,
    );
    const record = this.sheetRecord(meta);
    if (String(record['schema_ver'] ?? '') === CURRENT_SCHEMA_VERSION) return;
    const headers = [
      'schema_ver',
      'bookId',
      'bookFolderId',
      'bookSheetId',
      'createdAt',
      'updatedAt',
    ];
    const now = new Date().toISOString();
    await this.api.sheets(
      spreadsheetId,
      `/values/${encodeURIComponent(`${quoteSheetTitle(META_SHEET_NAME)}!A1:F2`)}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          values: [
            [...headers],
            [
              CURRENT_SCHEMA_VERSION,
              bookId,
              folderId,
              spreadsheetId,
              String(record['createdAt'] ?? now),
              now,
            ],
          ],
        }),
      },
    );
  }

  private sheetRecord(range: GoogleValueRange | undefined): Record<string, unknown> {
    const values = range?.values ?? [];
    if (values.length < 2) return {};
    return this.recordFromValues(values[0].map(String), values[1]);
  }

  private recordFromValues(headers: string[], values: unknown[]): Record<string, unknown> {
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']));
  }

  private stringArrayFromJson(value: unknown): string[] {
    if (typeof value !== 'string' || !value.trim()) return [];
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }

  private boolean(value: unknown): boolean {
    if (typeof value === 'boolean') return value;
    return String(value).toLowerCase() !== 'false';
  }

  private columnLetter(index: number): string {
    let value = index;
    let result = '';
    while (value > 0) {
      value--;
      result = String.fromCharCode(65 + (value % 26)) + result;
      value = Math.floor(value / 26);
    }
    return result;
  }

  private success<T>(data: T): ApiResponse<T> {
    return {
      status: 'success',
      message: '',
      email: '',
      role: 'admin',
      data,
    };
  }
}
