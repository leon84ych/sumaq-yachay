import { inject, Injectable } from '@angular/core';
import { GoogleAuthService } from '../../../features/authentication/services/google-auth-service';
import {
  CreateDomainResponseRaw,
  GASPaginatedResponseRaw,
  GASResponseRaw,
} from '../gas/gas-model.model';
import { GoogleApiClientService } from './google-api-client.service';
import { GoogleDriveBootstrapService } from './google-drive-bootstrap.service';
import { CATALOG_SHEET_NAME, headersForDomain, quoteSheetTitle } from './google-drive-schema';
import { GoogleSpreadsheet, GoogleValueRange } from './google-drive-models';
import { DomainApiPort } from '../persistence-api.port';

export const PAGE_SIZE = 50;

interface ResolvedBook {
  id: string;
  row: number;
  spreadsheetId: string;
}

@Injectable({ providedIn: 'root' })
export class GoogleDriveDomainApiService<
  TRaw = Record<string, unknown>,
> implements DomainApiPort<TRaw> {
  private readonly api = inject(GoogleApiClientService);
  private readonly bootstrap = inject(GoogleDriveBootstrapService);
  private readonly auth = inject(GoogleAuthService);

  async getDomainPaginated(
    bookRow: number,
    domain: string,
    page: number,
    pageSize: number | null,
  ): Promise<GASResponseRaw<GASPaginatedResponseRaw<TRaw>>> {
    const book = await this.resolveBook(bookRow);
    const sheet = await this.getSheet(book.spreadsheetId, domain);
    if (!sheet) {
      return this.success(this.paginated(book, domain, page, pageSize ?? PAGE_SIZE, [], 0));
    }
    const table = await this.readTable(book.spreadsheetId, domain);
    const records = table.map((row) => ({
      ...row.record,
      itemRow: row.row,
      bookId: book.id,
      bookRow: book.row,
    })) as TRaw[];
    const size = Math.max(1, pageSize ?? PAGE_SIZE);
    const start = (Math.max(1, page) - 1) * size;
    return this.success(
      this.paginated(book, domain, page, size, records.slice(start, start + size), records.length),
    );
  }

  async createDomain(
    bookRow: number,
    domain: string,
    headers: string[],
  ): Promise<GASResponseRaw<CreateDomainResponseRaw>> {
    const book = await this.resolveBook(bookRow);
    await this.ensureDomain(book.spreadsheetId, domain, headers);
    return this.success({
      row: book.row,
      createdSheet: domain,
      status: 'success',
    });
  }

  async deleteDomain(
    bookRow: number,
    domain: string,
  ): Promise<GASResponseRaw<Record<string, unknown>>> {
    const book = await this.resolveBook(bookRow);
    const sheet = await this.getSheet(book.spreadsheetId, domain);
    if (!sheet) throw new Error(`Sheet "${domain}" was not found.`);
    if (domain === '_meta') throw new Error('The _meta sheet is protected.');
    const table = await this.readTable(book.spreadsheetId, domain);
    await this.api.sheets(book.spreadsheetId, ':batchUpdate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ deleteSheet: { sheetId: sheet.sheetId } }] }),
    });
    return this.success({
      row: book.row,
      deletedSheet: domain,
      deletedRecordCount: table.length,
    });
  }

  async addDomainItem(
    bookRow: number,
    _bookId: string,
    domain: string,
    rowData: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<string> {
    const book = await this.resolveBook(bookRow);
    const headers = await this.ensureDomain(book.spreadsheetId, domain, headersForDomain(domain));
    const table = await this.readTable(book.spreadsheetId, domain);
    const id = String(rowData['id'] ?? '').trim();
    if (!id) throw new Error('A domain row id is required.');
    const existing = table.find((row) => String(row.record['id'] ?? '') === id);
    if (existing) {
      await this.updateDomainItem(bookRow, book.id, domain, rowData, signal);
      return id;
    }
    const row = this.normalizeRow(rowData, headers);
    await this.api.sheets(
      book.spreadsheetId,
      `/values/${encodeURIComponent(`${quoteSheetTitle(domain)}!A:A`)}:append?valueInputOption=RAW`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        ...(signal ? { signal } : {}),
        body: JSON.stringify({ values: [headers.map((header) => row[header] ?? '')] }),
      },
    );
    return id;
  }

  async updateDomainItem(
    bookRow: number,
    _bookId: string,
    domain: string,
    rowData: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<void> {
    const book = await this.resolveBook(bookRow);
    await this.ensureDomain(book.spreadsheetId, domain, headersForDomain(domain));
    const { headers, rows } = await this.readTableWithHeaders(book.spreadsheetId, domain);
    const id = String(rowData['id'] ?? '').trim();
    const current = rows.find((row) => String(row.record['id'] ?? '') === id);
    if (!current) throw new Error(`Record "${id}" was not found in ${domain}.`);
    const row = {
      ...current.record,
      ...this.normalizeRow(rowData, headers),
    };
    const range = `${quoteSheetTitle(domain)}!A${current.row}:${this.columnLetter(headers.length)}${current.row}`;
    await this.api.sheets(
      book.spreadsheetId,
      `/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        ...(signal ? { signal } : {}),
        body: JSON.stringify({ values: [headers.map((header) => row[header] ?? '')] }),
      },
    );
  }

  async deleteDomainItem(
    bookRow: number,
    _bookId: string,
    domain: string,
    itemId: string,
    _itemRow: number,
    signal?: AbortSignal,
  ): Promise<void> {
    const book = await this.resolveBook(bookRow);
    const sheet = await this.getSheet(book.spreadsheetId, domain);
    if (!sheet) throw new Error(`Sheet "${domain}" was not found.`);
    const table = await this.readTable(book.spreadsheetId, domain);
    const current = table.find((row) => String(row.record['id'] ?? '') === itemId);
    if (!current) throw new Error(`Record "${itemId}" was not found in ${domain}.`);
    await this.api.sheets(book.spreadsheetId, ':batchUpdate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      ...(signal ? { signal } : {}),
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: sheet.sheetId,
                dimension: 'ROWS',
                startIndex: current.row - 1,
                endIndex: current.row,
              },
            },
          },
        ],
      }),
    });
  }

  async getSheetNames(
    bookRow: number,
  ): Promise<GASResponseRaw<{ sheets: Array<{ index: number; name: string }> }>> {
    const book = await this.resolveBook(bookRow);
    const spreadsheet = await this.api.sheets<GoogleSpreadsheet>(book.spreadsheetId, '');
    return this.success({
      sheets: (spreadsheet.sheets ?? [])
        .filter((sheet) => sheet.properties.title !== '_meta')
        .map((sheet, index) => ({
          name: sheet.properties.title,
          index: sheet.properties.index ?? index,
        })),
    });
  }

  private async ensureDomain(
    spreadsheetId: string,
    domain: string,
    headers: string[],
  ): Promise<string[]> {
    const existing = await this.getSheet(spreadsheetId, domain);
    if (existing) {
      const current = await this.readHeaders(spreadsheetId, domain);
      const merged = [...new Set([...current, ...headers])];
      if (merged.length !== current.length) await this.writeHeaders(spreadsheetId, domain, merged);
      return merged;
    }

    await this.api.sheets(spreadsheetId, ':batchUpdate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: domain } } }] }),
    });
    await this.writeHeaders(spreadsheetId, domain, headers);
    return headers;
  }

  private async resolveBook(bookRow: number): Promise<ResolvedBook> {
    const layout = await this.bootstrap.ensureLayout();
    const range = `${quoteSheetTitle(CATALOG_SHEET_NAME)}!A:Z`;
    const catalog = await this.api.sheets<GoogleValueRange>(
      layout.catalogSpreadsheetId,
      `/values/${encodeURIComponent(range)}`,
    );
    const values = catalog.values ?? [];
    const rowIndex = Math.max(0, bookRow - 1);
    const row = values[rowIndex];
    if (!row) throw new Error(`Catalog row ${bookRow} was not found.`);
    const record = this.recordFromValues(values[0].map(String), row);
    const spreadsheetId = String(record['book_sheet_id'] ?? '');
    if (!spreadsheetId) throw new Error(`Catalog row ${bookRow} has no book spreadsheet.`);
    return { id: String(record['id'] ?? ''), row: bookRow, spreadsheetId };
  }

  private async getSheet(spreadsheetId: string, title: string) {
    const spreadsheet = await this.api.sheets<GoogleSpreadsheet>(spreadsheetId, '');
    return spreadsheet.sheets?.find((sheet) => sheet.properties.title === title)?.properties;
  }

  private async readHeaders(spreadsheetId: string, domain: string): Promise<string[]> {
    const range = `${quoteSheetTitle(domain)}!1:1`;
    const response = await this.api.sheets<GoogleValueRange>(
      spreadsheetId,
      `/values/${encodeURIComponent(range)}`,
    );
    return (response.values?.[0] ?? []).map(String);
  }

  private async writeHeaders(
    spreadsheetId: string,
    domain: string,
    headers: string[],
  ): Promise<void> {
    const range = `${quoteSheetTitle(domain)}!1:1`;
    await this.api.sheets(
      spreadsheetId,
      `/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [headers] }),
      },
    );
  }

  private async readTable(spreadsheetId: string, domain: string) {
    return (await this.readTableWithHeaders(spreadsheetId, domain)).rows;
  }

  private async readTableWithHeaders(spreadsheetId: string, domain: string) {
    const range = `${quoteSheetTitle(domain)}!A:ZZ`;
    const response = await this.api.sheets<GoogleValueRange>(
      spreadsheetId,
      `/values/${encodeURIComponent(range)}`,
    );
    const values = response.values ?? [];
    if (values.length === 0) return { headers: [], rows: [] };
    const headers = values[0].map(String);
    const rows = values.slice(1).flatMap((row, index) => {
      const record = this.recordFromValues(headers, row);
      return record['id'] ? [{ row: index + 2, record }] : [];
    });
    return { headers, rows };
  }

  private normalizeRow(
    rowData: Record<string, unknown>,
    headers: string[],
  ): Record<string, unknown> {
    const email = this.auth.currentUser()?.email ?? '';
    const data: Record<string, unknown> = { ...rowData, contributor: email, syncStatus: 'synced' };
    return Object.fromEntries(
      headers.map((header) => [header, data[header] ?? data[header.toLowerCase()] ?? '']),
    );
  }

  private paginated<T>(
    book: ResolvedBook,
    domain: string,
    page: number,
    pageSize: number,
    rows: T[],
    totalRows: number,
  ): GASPaginatedResponseRaw<T> {
    return {
      row: book.row,
      sheetName: domain,
      page,
      pageSize,
      totalRows,
      totalPages: Math.ceil(totalRows / pageSize),
      rows,
    };
  }

  private recordFromValues(headers: string[], values: unknown[]): Record<string, unknown> {
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']));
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

  private success<T>(data: T): GASResponseRaw<T> {
    return {
      status: 'success',
      message: '',
      email: this.auth.currentUser()?.email ?? '',
      role: 'admin',
      data,
    };
  }
}
