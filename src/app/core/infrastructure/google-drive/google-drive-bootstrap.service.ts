import { inject, Injectable } from '@angular/core';
import { GoogleApiClientService } from './google-api-client.service';
import {
  BASE_BOOK_DOMAIN,
  BOOK_FILE_NAME,
  CATALOG_FILE_NAME,
  CATALOG_HEADERS,
  CATALOG_SHEET_NAME,
  CURRENT_SCHEMA_VERSION,
  DRIVE_APP,
  DRIVE_BOOKS_NAME,
  DRIVE_ROOT_NAME,
  GOOGLE_MIME_FOLDER,
  GOOGLE_MIME_SPREADSHEET,
  META_HEADERS,
  META_SHEET_NAME,
  headersForDomain,
  quoteSheetTitle,
} from './google-drive-schema';
import { DriveFile, DriveLayout, GoogleSpreadsheet } from './google-drive-models';

interface DriveFileList {
  files: DriveFile[];
}

interface LockManager {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

@Injectable({ providedIn: 'root' })
export class GoogleDriveBootstrapService {
  private readonly api = inject(GoogleApiClientService);
  private layoutPromise: Promise<DriveLayout> | null = null;

  async ensureLayout(): Promise<DriveLayout> {
    if (!this.layoutPromise) {
      this.layoutPromise = this.withBootstrapLock(() => this.bootstrap()).catch((error) => {
        this.layoutPromise = null;
        throw error;
      });
    }
    return this.layoutPromise;
  }

  async ensureBookStorage(bookId: string): Promise<{
    folderId: string;
    spreadsheetId: string;
  }> {
    const layout = await this.ensureLayout();
    const lockName = `sumaq-yachay-book-${bookId}`;
    const locks = navigator.locks as LockManager | undefined;
    const create = async () => {
      const folder = await this.findOrCreateFile({
        name: bookId,
        mimeType: GOOGLE_MIME_FOLDER,
        parents: [layout.booksFolderId],
        properties: { app: DRIVE_APP, kind: 'book-folder', bookId },
      });
      const spreadsheet = await this.findOrCreateFile({
        name: BOOK_FILE_NAME,
        mimeType: GOOGLE_MIME_SPREADSHEET,
        parents: [folder.id],
        properties: { app: DRIVE_APP, kind: 'book-sheet', bookId },
      });
      await this.ensureBookSpreadsheet(spreadsheet.id, bookId, folder.id);
      return { folderId: folder.id, spreadsheetId: spreadsheet.id };
    };
    return locks ? locks.request(lockName, create) : create();
  }

  async findBookById(bookId: string): Promise<DriveFile | undefined> {
    const files = await this.findFiles(
      [
        { key: 'app', value: DRIVE_APP },
        { key: 'kind', value: 'book-sheet' },
        { key: 'bookId', value: bookId },
      ],
      GOOGLE_MIME_SPREADSHEET,
    );
    return files[0];
  }

  private async bootstrap(): Promise<DriveLayout> {
    const root = await this.findOrCreateFile({
      name: DRIVE_ROOT_NAME,
      mimeType: GOOGLE_MIME_FOLDER,
      properties: { app: DRIVE_APP, kind: 'root' },
    });
    const books = await this.findOrCreateFile({
      name: DRIVE_BOOKS_NAME,
      mimeType: GOOGLE_MIME_FOLDER,
      parents: [root.id],
      properties: { app: DRIVE_APP, kind: 'books-folder' },
    });
    const catalog = await this.findOrCreateFile({
      name: CATALOG_FILE_NAME,
      mimeType: GOOGLE_MIME_SPREADSHEET,
      parents: [root.id],
      properties: { app: DRIVE_APP, kind: 'catalog' },
    });
    const sheets = await this.ensureCatalogSpreadsheet(catalog.id);
    return {
      rootFolderId: root.id,
      booksFolderId: books.id,
      catalogSpreadsheetId: catalog.id,
      catalogSheetId: sheets.catalogSheetId,
      metaSheetId: sheets.metaSheetId,
    };
  }

  private async ensureCatalogSpreadsheet(spreadsheetId: string): Promise<{
    catalogSheetId: number;
    metaSheetId: number;
  }> {
    const spreadsheet = await this.api.sheets<GoogleSpreadsheet>(spreadsheetId, '');
    const defaultSheet = spreadsheet.sheets?.[0]?.properties;
    const requests: unknown[] = [];
    if (defaultSheet) {
      requests.push({
        updateSheetProperties: {
          properties: { sheetId: defaultSheet.sheetId, title: META_SHEET_NAME },
          fields: 'title',
        },
      });
    }
    if (!spreadsheet.sheets?.some((sheet) => sheet.properties.title === CATALOG_SHEET_NAME)) {
      requests.push({ addSheet: { properties: { title: CATALOG_SHEET_NAME } } });
    }
    if (requests.length) {
      await this.api.sheets(spreadsheetId, ':batchUpdate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
      });
    }
    const refreshed = await this.api.sheets<GoogleSpreadsheet>(spreadsheetId, '');
    const metaSheetId = this.sheetId(refreshed, META_SHEET_NAME);
    const catalogSheetId = this.sheetId(refreshed, CATALOG_SHEET_NAME);
    await this.ensureHeaders(spreadsheetId, META_SHEET_NAME, ['key', 'value']);
    await this.ensureHeaders(spreadsheetId, CATALOG_SHEET_NAME, [...CATALOG_HEADERS]);
    await this.ensureMeta(spreadsheetId, [
      ['app', DRIVE_APP],
      ['schema_ver', CURRENT_SCHEMA_VERSION],
      ['kind', 'catalog'],
    ]);
    return { catalogSheetId, metaSheetId };
  }

  private async ensureBookSpreadsheet(
    spreadsheetId: string,
    bookId: string,
    folderId: string,
  ): Promise<void> {
    const spreadsheet = await this.api.sheets<GoogleSpreadsheet>(spreadsheetId, '');
    const titles = new Set(spreadsheet.sheets?.map((sheet) => sheet.properties.title) ?? []);
    const requests: unknown[] = [];
    if (!titles.has(META_SHEET_NAME) && spreadsheet.sheets?.[0]) {
      requests.push({
        updateSheetProperties: {
          properties: {
            sheetId: spreadsheet.sheets[0].properties.sheetId,
            title: META_SHEET_NAME,
          },
          fields: 'title',
        },
      });
      titles.add(META_SHEET_NAME);
    }
    if (!titles.has(BASE_BOOK_DOMAIN)) {
      requests.push({ addSheet: { properties: { title: BASE_BOOK_DOMAIN } } });
      titles.add(BASE_BOOK_DOMAIN);
    }
    if (requests.length) {
      await this.api.sheets(spreadsheetId, ':batchUpdate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
      });
    }
    await this.ensureHeaders(spreadsheetId, META_SHEET_NAME, [...META_HEADERS]);
    await this.ensureHeaders(spreadsheetId, BASE_BOOK_DOMAIN, headersForDomain(BASE_BOOK_DOMAIN));
    const now = new Date().toISOString();
    await this.ensureMeta(
      spreadsheetId,
      [[CURRENT_SCHEMA_VERSION, bookId, folderId, spreadsheetId, now, now]],
      META_SHEET_NAME,
      [...META_HEADERS],
    );
  }

  private async ensureHeaders(
    spreadsheetId: string,
    sheet: string,
    headers: string[],
  ): Promise<void> {
    const range = `${quoteSheetTitle(sheet)}!1:1`;
    let response: { values?: unknown[][] } = {};
    response = await this.api
      .sheets<{ values?: unknown[][] }>(spreadsheetId, `/values/${encodeURIComponent(range)}`)
      .catch(() => ({}));
    const existing = (response.values?.[0] ?? []).map(String);
    const merged = [...new Set([...existing, ...headers])];
    if (existing.length === merged.length) return;
    await this.api.sheets(
      spreadsheetId,
      `/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ range, values: [merged] }),
      },
    );
  }

  private async ensureMeta(
    spreadsheetId: string,
    values: unknown[][],
    sheet = META_SHEET_NAME,
    headers: string[] = ['key', 'value'],
  ): Promise<void> {
    const range = `${quoteSheetTitle(sheet)}!A2:${String.fromCharCode(64 + headers.length)}`;
    const existing = await this.api.sheets<{ values?: unknown[][] }>(
      spreadsheetId,
      `/values/${encodeURIComponent(range)}`,
    );
    if (existing.values?.length) return;
    await this.api.sheets(
      spreadsheetId,
      `/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ range, values }),
      },
    );
  }

  private async findOrCreateFile(input: {
    name: string;
    mimeType: string;
    parents?: string[];
    properties: Record<string, string>;
  }): Promise<DriveFile> {
    const existing = await this.findFiles(
      Object.entries(input.properties).map(([key, value]) => ({ key, value })),
      input.mimeType,
      input.parents?.[0],
    );
    if (existing.length) return existing[0];
    return this.api.drive<DriveFile>('/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: input.name,
        mimeType: input.mimeType,
        ...(input.parents ? { parents: input.parents } : {}),
        appProperties: input.properties,
      }),
    });
  }

  private async findFiles(
    properties: Array<{ key: string; value: string }>,
    mimeType: string,
    parentId?: string,
  ): Promise<DriveFile[]> {
    const query = [
      'trashed=false',
      `mimeType='${mimeType}'`,
      ...properties.map(
        (property) => `appProperties has { key='${property.key}' and value='${property.value}' }`,
      ),
      ...(parentId ? [`'${parentId}' in parents`] : []),
    ].join(' and ');
    const params = new URLSearchParams({
      q: query,
      fields: 'files(id,name,mimeType,parents,appProperties)',
      pageSize: '10',
      orderBy: 'createdTime',
    });
    const result = await this.api.drive<DriveFileList>(`/files?${params.toString()}`);
    return result.files ?? [];
  }

  private sheetId(spreadsheet: GoogleSpreadsheet, title: string): number {
    const id = spreadsheet.sheets?.find((sheet) => sheet.properties.title === title)?.properties
      .sheetId;
    if (id === undefined) throw new Error(`Google Sheet tab "${title}" was not created.`);
    return id;
  }

  private async withBootstrapLock<T>(callback: () => Promise<T>): Promise<T> {
    const locks = navigator.locks as LockManager | undefined;
    return locks ? locks.request('sumaq-yachay-drive-bootstrap', callback) : callback();
  }
}
