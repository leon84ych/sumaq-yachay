// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { GoogleApiClientService } from './google-api-client.service';
import { GoogleDriveBootstrapService } from './google-drive-bootstrap.service';
import { GOOGLE_MIME_FOLDER, GOOGLE_MIME_SPREADSHEET } from './google-drive-schema';

describe('GoogleDriveBootstrapService', () => {
  it('creates the tagged Drive tree once and reuses it by appProperties', async () => {
    const files: Array<Record<string, unknown>> = [];
    const sheets = new Map<string, { titles: string[]; values: Map<string, unknown[][]> }>();
    const api = {
      drive: vi.fn(async (path: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          const body = JSON.parse(String(init.body));
          const id = `file-${files.length + 1}`;
          const file = { ...body, id };
          files.push(file);
          if (body.mimeType === GOOGLE_MIME_SPREADSHEET) {
            sheets.set(id, { titles: ['Sheet1'], values: new Map() });
          }
          return file;
        }
        const query = new URL(`https://example.test${path}`).searchParams.get('q') ?? '';
        const mimeMatch = query.match(/mimeType='([^']+)'/);
        const properties = [...query.matchAll(/key='([^']+)' and value='([^']+)'/g)];
        return {
          files: files.filter(file =>
            file['mimeType'] === mimeMatch?.[1] &&
            properties.every(([, key, value]) =>
              (file['appProperties'] as Record<string, string>)?.[key] === value,
            ),
          ),
        };
      }),
      sheets: vi.fn(async (
        spreadsheetId: string,
        path: string,
        init?: RequestInit,
      ) => {
        const state = sheets.get(spreadsheetId);
        if (!state) throw new Error(`Unknown spreadsheet ${spreadsheetId}`);
        if (!path) {
          return {
            spreadsheetId,
            sheets: state.titles.map((title, sheetId) => ({
              properties: { title, sheetId, index: sheetId },
            })),
          };
        }
        if (path === ':batchUpdate') {
          const body = JSON.parse(String(init?.body));
          for (const request of body.requests ?? []) {
            if (request.updateSheetProperties) {
              state.titles[request.updateSheetProperties.properties.sheetId] =
                request.updateSheetProperties.properties.title;
            }
            if (request.addSheet) state.titles.push(request.addSheet.properties.title);
          }
          return {};
        }
        if (path.startsWith('/values/')) {
          const range = decodeURIComponent(path.split('/values/')[1].split('?')[0]);
          if (init?.method === 'PUT') {
            const body = JSON.parse(String(init.body));
            state.values.set(range, body.values);
            return {};
          }
          return { values: state.values.get(range) ?? [] };
        }
        throw new Error(`Unexpected Sheets path ${path}`);
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        GoogleDriveBootstrapService,
        { provide: GoogleApiClientService, useValue: api },
      ],
    });
    const service = TestBed.inject(GoogleDriveBootstrapService);

    const first = await service.ensureLayout();
    const second = await service.ensureLayout();
    const book1 = await service.ensureBookStorage('book-1');
    const book2 = await service.ensureBookStorage('book-1');

    expect(second).toEqual(first);
    expect(book2).toEqual(book1);
    expect(files.filter(file => file['appProperties'] &&
      (file['appProperties'] as Record<string, string>)['kind'] === 'root')).toHaveLength(1);
    expect(files.filter(file => file['appProperties'] &&
      (file['appProperties'] as Record<string, string>)['kind'] === 'books-folder')).toHaveLength(1);
    expect(files.filter(file => file['appProperties'] &&
      (file['appProperties'] as Record<string, string>)['kind'] === 'catalog')).toHaveLength(1);
    expect(files.filter(file => file['appProperties'] &&
      (file['appProperties'] as Record<string, string>)['kind'] === 'book-folder')).toHaveLength(1);
    expect(files.filter(file => file['mimeType'] === GOOGLE_MIME_FOLDER).every(file =>
      !Array.isArray(file['parents']) ||
        file['parents'].length === 0 ||
        (file['parents'] as string[]).every(Boolean),
    )).toBe(true);
    expect(files.filter(file => file['appProperties'] &&
      (file['appProperties'] as Record<string, string>)['kind'] === 'book-sheet')).toHaveLength(1);
    expect(sheets.get(book1.spreadsheetId)?.titles).toEqual(['_meta', 'INDEX']);
  });
});
