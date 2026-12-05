// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IndexRecord } from '../../../features/domain/index/model/index-model';
import { IndexGASRepository } from '../../../features/domain/index/services/index-gas-repository';
import { NoteGASRepository } from '../../../features/domain/notes/services/notes-gas-repository';
import { NoteRecord } from '../../../features/domain/notes/model/notes-model';
import { LocalDBService } from '../../../shared/local-db/local-db.service';
import { PermissionService } from '../../services/permission/permission.service';
import { TOKEN_KEY } from './gas-constants.constants';

describe('abortable domain writes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.removeItem(TOKEN_KEY);
    TestBed.resetTestingModule();
  });

  it('passes the supplied signal through the repository to create, update, and delete fetches', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ status: 'success', data: { id: 'server-id' } }),
    });
    vi.stubGlobal('fetch', fetchSpy);
    localStorage.setItem(TOKEN_KEY, 'token');
    const getBook = vi.fn()
      .mockResolvedValueOnce({ name: 'Catalog book', author: 'Catalog author' })
      .mockResolvedValueOnce({ name: 'Updated book', author: 'Updated author' });
    TestBed.configureTestingModule({ providers: [
      { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      { provide: PermissionService, useValue: { setRole: vi.fn() } },
      { provide: LocalDBService, useValue: { indexedDB: { books: { get: getBook } } } },
    ] });
    const repository = TestBed.inject(IndexGASRepository);
    const created = new Date('2025-01-02T03:04:05.000Z');
    const updated = new Date('2025-02-02T03:04:05.000Z');
    const record: IndexRecord = {
      id: 'item', bookId: 'book', bookRow: 7, itemRow: 8, chapter: 'Chapter', theme: 'Theme',
      subtheme: '', tags: ['#tag'], contributor: 'reader', syncStatus: 'pending', feed: 3,
      created, updated,
    };
    const controller = new AbortController();
    const requestStartedAt = Date.now();
    await repository.addDomainItem(record, controller.signal);
    await repository.updateDomainItem(record, controller.signal);
    const requestFinishedAt = Date.now();
    await repository.deleteDomainItem(record, controller.signal);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    for (const call of fetchSpy.mock.calls) {
      expect(call[1].signal).toBe(controller.signal);
    }
    const create = JSON.parse(fetchSpy.mock.calls[0][1].body as string);
    const update = JSON.parse(fetchSpy.mock.calls[1][1].body as string);
    const deletion = JSON.parse(fetchSpy.mock.calls[2][1].body as string);
    expect(create).toMatchObject({ action: 'CREATE_ROW', row: 7, rows: [{ id: 'item', itemRow: 8 }] });
    expect(update).toMatchObject({ action: 'UPDATE_ROW', row: 7, rows: [{ id: 'item', itemRow: 8 }] });
    expect(update.rows[0]).not.toHaveProperty('itemId');
    expect(create.rows[0]).toMatchObject({ book: 'Catalog book', author: 'Catalog author' });
    expect(update.rows[0]).toMatchObject({ book: 'Updated book', author: 'Updated author' });
    expect(create.rows[0]).toMatchObject({ created: created.toISOString(), updated: expect.any(String) });
    expect(update.rows[0]).toMatchObject({ created: created.toISOString(), updated: expect.any(String) });
    for (const timestamp of [create.rows[0].updated, update.rows[0].updated]) {
      expect(Date.parse(timestamp as string)).toBeGreaterThanOrEqual(requestStartedAt);
      expect(Date.parse(timestamp as string)).toBeLessThanOrEqual(requestFinishedAt);
      expect(timestamp).not.toBe(updated.toISOString());
    }
    expect(create.rows[0]).not.toHaveProperty('feed');
    expect(update.rows[0]).not.toHaveProperty('feed');
    expect(repository.mapper.toRecord({ ...repository.mapper.toRaw(record), tags: '#tag' })).not.toHaveProperty('feed');
    expect(deletion).toMatchObject({ action: 'DELETE_ROW', bookRow: 7, itemId: 'item', itemRow: 8, bookId: 'book', sheetName: 'INDEX' });
    expect(deletion).not.toHaveProperty('row');
  });

  it('sends Notes create, update and delete payloads with the right row identities', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ status: 'success', data: { id: 'note-1' } }),
    });
    vi.stubGlobal('fetch', fetchSpy);
    localStorage.setItem(TOKEN_KEY, 'token');
    TestBed.configureTestingModule({ providers: [
      { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      { provide: PermissionService, useValue: { setRole: vi.fn() } },
      { provide: LocalDBService, useValue: { indexedDB: {
        books: { get: async () => ({ name: 'Book', author: 'Author' }) },
      } } },
    ] });
    const repository = TestBed.inject(NoteGASRepository);
    const note: NoteRecord = {
      id: 'note-1', bookId: 'book', bookRow: 7, itemRow: 8,
      title: 'Thought', type: 'Idea', text: 'Insight', color: '#123456',
      tags: ['#memory'], contributor: 'reader', syncStatus: 'pending',
    };
    await repository.addDomainItem(note);
    await repository.updateDomainItem(note);
    await repository.deleteDomainItem(note);
    const [create, update, deletion] = fetchSpy.mock.calls.map((call) => JSON.parse(call[1].body as string));
    expect(create).toMatchObject({
      action: 'CREATE_ROW', row: 7, sheetName: 'NOTES', rows: [{
        id: 'note-1', bookId: 'book', bookRow: 7, itemRow: 8,
        title: 'Thought', type: 'Idea', text: 'Insight', color: '#123456', tags: '#memory',
      }],
    });
    expect(update).toMatchObject({
      action: 'UPDATE_ROW', row: 7, sheetName: 'NOTES',
      rows: [{ id: 'note-1', bookRow: 7, itemRow: 8, tags: '#memory' }],
    });
    expect(update.rows[0]).not.toHaveProperty('itemId');
    expect(deletion).toMatchObject({
      action: 'DELETE_ROW', bookId: 'book', bookRow: 7, sheetName: 'NOTES', itemId: 'note-1', itemRow: 8,
    });
  });

  it('rejects a delete without an explicit success response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
    localStorage.setItem(TOKEN_KEY, 'token');
    TestBed.configureTestingModule({ providers: [
      { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      { provide: PermissionService, useValue: { setRole: vi.fn() } },
    ] });
    const repository = TestBed.inject(IndexGASRepository);
    const record: IndexRecord = {
      id: 'item', bookId: 'book', bookRow: 7, itemRow: 8, chapter: 'Chapter', theme: 'Theme',
      subtheme: '', tags: [], contributor: '', syncStatus: 'pending',
    };
    await expect(repository.deleteDomainItem(record)).rejects.toThrow('BOOK_DETAIL.ERRORS.DELETE_ROW_FAILED');
  });
});