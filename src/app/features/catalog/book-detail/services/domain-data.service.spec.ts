// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../core/services/config/config.service';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { TagPickerService } from '../../../../shared/tag-picker/tag-picker.service';
import { BookDriveRepository } from '../../book/services/book-drive-repository';
import { IndexRepository } from '../../../domain/index/services/index-repository';
import { DomainDataService } from './domain-data.service';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { BackgroundRetrievalService } from '../../../../core/services/sync/background-retrieval.service';
import { USE_BACKEND_DOMAIN_API } from '../../../../core/infrastructure/be-api/be-domain-mode';
import { BookEntryCountService } from '../../book/services/book-entry-count.service';

describe('DomainDataService', () => {
  let sampleMode: boolean;
  let getBookInfo: ReturnType<typeof vi.fn>;
  let getIndex: ReturnType<typeof vi.fn>;
  let loadTags: ReturnType<typeof vi.fn>;
  let localSyncStatus: 'pending' | 'synced' | 'error';
  let showInfo: ReturnType<typeof vi.fn>;
  let showError: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sampleMode = true;
    localSyncStatus = 'synced';
    showInfo = vi.fn();
    showError = vi.fn();
    getBookInfo = vi.fn().mockResolvedValue({
      status: 'success',
      data: { id: { id: 'book-1', row: 1 }, domains: [{ id: 'INDEX', index: 0, count: 2 }] },
    });
    getIndex = vi.fn().mockResolvedValue([]);
    loadTags = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: USE_BACKEND_DOMAIN_API, useValue: false },
        { provide: BookEntryCountService, useValue: { recalculate: vi.fn().mockResolvedValue(2) } },
        { provide: ConfigService, useValue: { isLocalSampleDataEnabled: () => sampleMode } },
        { provide: BookDriveRepository, useValue: { getBookInfo } },
        { provide: IndexRepository, useValue: { getDomain: getIndex } },
        { provide: TagPickerService, useValue: { loadBookTagsByRow: loadTags } },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
        { provide: GlobalMessageService, useValue: { showInfo, showError, showSuccess: vi.fn() } },
        { provide: DOMAIN_API, useValue: {} },
        { provide: LocalDBService, useValue: { indexedDB: {
          books: { where: () => ({ equals: () => ({ first: async () => ({ id: 'book-1', row: 1, syncStatus: localSyncStatus }) }) }) },
          table: (name: string) => ({ where: () => ({ equals: () => ({ count: async () => name === 'indexes' ? 2 : 0 }) }) }),
        } } },
      ],
    });
  });

  it('discovers sample domains from LocalDB without contacting Drive', async () => {
    const service = TestBed.inject(DomainDataService);
    await service.loadForCatalog(1);
    expect(service.bookInfo()?.id).toBe('book-1');
    expect(service.domainsInfo()).toEqual([
      { id: 'INDEX', index: 0, count: 2 },
      { id: 'NOTES', index: 10, count: 0 },
    ]);
    expect(loadTags).toHaveBeenCalledWith(1);
    expect(getBookInfo).not.toHaveBeenCalled();
    expect(getIndex).not.toHaveBeenCalled();
  });

  it('fetches backend domains regardless of cached counts and hides empty domains', async () => {
    sampleMode = false;
    TestBed.overrideProvider(USE_BACKEND_DOMAIN_API, { useValue: true });
    const service = TestBed.inject(DomainDataService);
    const getDomain = vi.fn().mockResolvedValue([]);
    Reflect.set(service, 'injector', { get: () => ({ getDomain }) });

    await service.loadForCatalog(1);
    await vi.waitFor(() => expect(getDomain).toHaveBeenCalledTimes(12));
    await vi.waitFor(() => expect(service.domainsInfo()).toEqual([{ id: 'INDEX', index: 0, count: 2 }]));
    expect(getBookInfo).not.toHaveBeenCalled();
    expect(getDomain).toHaveBeenCalledWith(1, null);
  });

  it('shows local domains immediately and refreshes remote metadata in the background', async () => {
    sampleMode = false;
    let resolveBookInfo!: (response: unknown) => void;
    getBookInfo.mockReturnValue(new Promise((resolve) => { resolveBookInfo = resolve; }));
    const service = TestBed.inject(DomainDataService);

    await service.loadForCatalog(1);

    expect(service.bookInfo()).toMatchObject({ id: 'book-1', syncStatus: 'synced' });
    expect(service.domainsInfo()).toEqual([{ id: 'INDEX', index: 0, count: 2 }]);
    expect(service.isLoading()).toBe(false);
    expect(getBookInfo).toHaveBeenCalledWith(1);
    expect(getIndex).not.toHaveBeenCalled();

    resolveBookInfo({
      status: 'success',
      data: { id: { id: 'book-1', row: 1 }, domains: [{ id: 'INDEX', index: 0, count: 3 }] },
    });
    await vi.waitFor(() => expect(getIndex).toHaveBeenCalledWith(1, 3, expect.any(Function)));
  });

  it('reports retrieval progress and informs the user when local and remote counts differ', async () => {
    sampleMode = false;
    getBookInfo.mockResolvedValue({
      status: 'success',
      data: { id: { id: 'book-1', row: 1 }, domains: [{ id: 'INDEX', index: 0, count: 5 }] },
    });
    let releasePage!: () => void;
    getIndex.mockImplementation(async (_row: number, _total: number, onPage: (n: number) => void) => {
      onPage(2);
      await new Promise<void>((resolve) => { releasePage = resolve; });
      onPage(3);
      return [];
    });
    const progress = TestBed.inject(BackgroundRetrievalService);

    await TestBed.inject(DomainDataService).loadForCatalog(1);

    await vi.waitFor(() => expect(progress.remaining()).toBe(3));
    expect(progress.isRetrieving()).toBe(true);
    expect(showInfo).toHaveBeenCalledWith('BOOK_DETAIL.BACKGROUND_RETRIEVAL.STARTED');
    releasePage();
    await vi.waitFor(() => expect(progress.isRetrieving()).toBe(false));
    expect(progress.remaining()).toBe(0);
  });

  it('does not contact the server for domains whose local count matches', async () => {
    sampleMode = false;
    const service = TestBed.inject(DomainDataService);

    await service.loadForCatalog(1);

    await vi.waitFor(() => expect(getBookInfo).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));
    expect(getIndex).not.toHaveBeenCalled();
    expect(TestBed.inject(BackgroundRetrievalService).isRetrieving()).toBe(false);
  });

  it('overwrites every domain from the server on manual reload even when counts match', async () => {
    sampleMode = false;
    const overwriteIndex = vi.fn().mockResolvedValue([]);
    TestBed.overrideProvider(IndexRepository, { useValue: { getDomain: getIndex, overwriteFromServer: overwriteIndex } });
    const service = TestBed.inject(DomainDataService);

    await service.overwriteFromServer(1);

    expect(overwriteIndex).toHaveBeenCalledWith(1, 2, expect.any(Function));
    expect(getIndex).not.toHaveBeenCalled();
    expect(loadTags).toHaveBeenCalledWith(1);
    expect(service.isOverwriting()).toBe(false);
  });

  it('keeps the catalog row and id when the server ID tab reports a different row', async () => {
    sampleMode = false;
    getBookInfo.mockResolvedValue({
      status: 'success',
      data: { id: { id: 'id-tab-book', row: 2, name: 'Remote name' }, domains: [{ id: 'INDEX', index: 0, count: 2 }] },
    });
    const service = TestBed.inject(DomainDataService);

    await service.loadForCatalog(7);

    await vi.waitFor(() => expect(service.bookInfo()?.name).toBe('Remote name'));
    expect(service.bookInfo()).toMatchObject({ id: 'book-1', row: 7 });
  });

  it('shows session-expired info when a synced cached book cannot refresh', async () => {
    sampleMode = false;
    getBookInfo.mockRejectedValue(new Error('AUTHENTICATION_REQUIRED_READ'));

    await TestBed.inject(DomainDataService).loadForCatalog(1);

    await vi.waitFor(() => expect(showInfo).toHaveBeenCalledWith('BOOK_DETAIL.SESSION_EXPIRED'));
    expect(showError).not.toHaveBeenCalled();
  });

  it('shows an error when a pending cached book cannot refresh', async () => {
    sampleMode = false;
    localSyncStatus = 'pending';
    getBookInfo.mockRejectedValue(new Error('AUTHENTICATION_REQUIRED_READ'));

    await TestBed.inject(DomainDataService).loadForCatalog(1);

    await vi.waitFor(() => expect(showError).toHaveBeenCalledWith('AUTHENTICATION_REQUIRED_READ'));
    expect(showInfo).not.toHaveBeenCalled();
  });
});