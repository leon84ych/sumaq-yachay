import { computed, inject, Injectable, Injector, signal, Type } from '@angular/core';
import { DomainInfo, DomainSheet } from '../models/domain-sheet.model';
import { sortDomainTabs } from '../models/domain-sheet-config';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { GlobalMessageService } from '../../../../core/services/global-message.service';
import { BookDriveRepository } from '../../book/services/book-drive-repository';
import { BookRecord } from '../../book/models/book-item.model';
import { IndexRepository } from '../../../domain/index/services/index-repository';
import { TagPickerService } from '../../../../shared/tag-picker/tag-picker.service';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { GlobalLoadingService } from '../../../../core/services/loading/global-loading.service';
import { ConfigService } from '../../../../core/services/config/config.service';
import { LOCAL_SAMPLE_DOMAIN_TABLES } from '../../../../core/services/storage/local-sample-data';
import { TranslocoService } from '@jsverse/transloco';
import { BackgroundRetrievalService } from '../../../../core/services/sync/background-retrieval.service';
import { LocalDomainRepositoryAbstract } from '../../../domain/shared/domain-repository/local-domain-repository-abstract';
import { Domain } from '../../../domain/shared/model/domain-shared-model';
import { ConceptRepository } from '../../../domain/concepts/services/concepts-repository';
import { QuoteRepository } from '../../../domain/quotes/services/quotes-repository';
import { PassageRepository } from '../../../domain/passages/services/passages-repository';
import { CharacterRepository } from '../../../domain/characters/services/characters-repository';
import { PlaceRepository } from '../../../domain/places/services/places-repository';
import { BookEventRepository } from '../../../domain/events/services/book-events-repository';
import { RelationRepository } from '../../../domain/relations/services/relations-repository';
import { AssociationRepository } from '../../../domain/associations/services/associations-repository';
import { GlossaryRepository } from '../../../domain/glossary/services/glossary-repository';
import { QuestionRepository } from '../../../domain/questions/services/questions-repository';
import { NoteRepository } from '../../../domain/notes/services/notes-repository';
import type { Table } from 'dexie';
import { liveQuery } from 'dexie';
import { BookEntryCountService } from '../../book/services/book-entry-count.service';
import { USE_BACKEND_DOMAIN_API } from '../../../../core/infrastructure/be-api/be-domain-mode';

const DOMAIN_REPOSITORIES: Record<string, Type<LocalDomainRepositoryAbstract<Domain>>> = {
  INDEX: IndexRepository,
  CONCEPTS: ConceptRepository,
  QUOTES: QuoteRepository,
  PASSAGES: PassageRepository,
  CHARACTER: CharacterRepository,
  PLACES: PlaceRepository,
  BOOK_EVENTS: BookEventRepository,
  RELATIONS: RelationRepository,
  ASSOCIATIONS: AssociationRepository,
  GLOSARY: GlossaryRepository,
  NOTES: NoteRepository,
  QUESTIONS: QuestionRepository,
};

@Injectable({
  providedIn: 'root',
})
export class DomainDataService {
  readonly usesBackend = inject(USE_BACKEND_DOMAIN_API);
  readonly isLoading = signal<boolean>(false);
  readonly isOverwriting = signal<boolean>(false);

  readonly sheets = signal<DomainSheet<Record<string, unknown>>[]>([]);

  readonly sheetNames = computed(() =>
    this.sheets()
      .filter((sheet) => sheet.name != 'ID')
      .map((sheet) => sheet.name),
  );

  private bookDriveRepository = inject(BookDriveRepository);
  private globalMessageService = inject(GlobalMessageService);
  private tagPickerService = inject(TagPickerService);
  private injector = inject(Injector);
  private backgroundRetrieval = inject(BackgroundRetrievalService);
  private gasDomainAPI = inject(DOMAIN_API);
  private globalLoadingService = inject(GlobalLoadingService);
  private localDBService = inject(LocalDBService);
  private configService = inject(ConfigService);
  private transloco = inject(TranslocoService);
  private loadRequestId = 0;
  private readonly entryCounts = inject(BookEntryCountService);

  readonly domainsInfo = signal<DomainInfo[]>([]);
  readonly domainsNames = computed(() =>
    sortDomainTabs(
      this.domainsInfo()
        .filter((domain) => domain.id !== 'ID')
        .map((domain) => ({
          ...domain,
          name: domain.id,
        })),
    ).map((domain) => domain.id),
  );

  readonly bookInfo = signal<BookRecord | null>(null);

  /**
   * Loads the sheet (tab) names of the Domain Data owned by a Book row
   */
  async loadForCatalog(row: number): Promise<void> {
    const requestId = ++this.loadRequestId;
    this.sheets.set([]);
    this.isLoading.set(true);
    const operation = this.globalLoadingService.begin();
    let localBook: BookRecord | undefined;
    try {
      const database = this.localDBService.indexedDB;
      localBook = await database.books.where('row').equals(row).first();
      this.bookInfo.set(localBook ?? null);
      const domains = localBook
        ? await Promise.all(
            Object.entries(LOCAL_SAMPLE_DOMAIN_TABLES).map(async ([id, tableName], index) => ({
              id,
              index,
              count: await database.table(tableName).where('bookId').equals(localBook!.id).count(),
            })),
          )
        : [];
      this.domainsInfo.set(
        domains.filter(
          (domain) =>
            domain.count > 0 ||
            (this.configService.isLocalSampleDataEnabled() && domain.id === 'NOTES'),
        ),
      );
      if (localBook && domains.some((domain) => domain.id === 'INDEX' && domain.count > 0)) {
        await this.tagPickerService.loadBookTagsByRow(row);
      }
    } catch (error: unknown) {
      this.globalMessageService.showError(
        error instanceof Error ? error.message : 'Failed to load local book data.',
      );
    } finally {
      this.isLoading.set(false);
      this.globalLoadingService.end(operation);
    }

    if (this.configService.isLocalSampleDataEnabled() || requestId !== this.loadRequestId) return;
    if (this.usesBackend) {
      void this.refreshBackendDomains(row, localBook, requestId).catch((error: unknown) => {
        if (requestId === this.loadRequestId) {
          this.globalMessageService.showError(
            error instanceof Error ? error.message : 'Failed to refresh backend domains.',
          );
        }
      });
      return;
    }
    void this.refreshRemoteDomains(row, localBook, requestId);
  }

  private async refreshBackendDomains(
    row: number,
    book: BookRecord | undefined | null,
    requestId: number,
  ): Promise<void> {
    if (!book) throw new Error(`Catalog row ${row} was not found locally.`);
    const failed: string[] = [];
    for (const [index, [domain, repositoryType]] of Object.entries(DOMAIN_REPOSITORIES).entries()) {
      try {
        await this.injector.get(repositoryType).getDomain(row, null);
        if (requestId !== this.loadRequestId) return;
        const count = await this.countLocalDomainRecords(book.id, domain);
        this.setBackendDomainCount(domain, index, count);
        if (domain === 'INDEX') await this.tagPickerService.loadBookTagsByRow(row);
      } catch (error) {
        console.error(`Failed to retrieve domain ${domain}:`, error);
        failed.push(domain);
      }
    }
    if (requestId !== this.loadRequestId) return;
    if (failed.length) {
      this.globalMessageService.showError(
        this.transloco.translate('BOOK_DETAIL.BACKGROUND_RETRIEVAL.FAILED', {
          domains: failed.join(', '),
        }),
      );
    }
    await this.entryCounts.recalculate(row);
  }

  setBackendDomainCount(domain: string, index: number, count: number): void {
    this.domainsInfo.update((domains) => {
      const others = domains.filter((item) => item.id !== domain);
      return count > 0 ? [...others, { id: domain, index, count }] : others;
    });
  }

  private async refreshRemoteDomains(
    row: number,
    localBook: BookRecord | undefined,
    requestId: number,
  ): Promise<void> {
    try {
      const domains = await this.fetchRemoteDomains(row);
      if (requestId !== this.loadRequestId) return;

      this.applyRemoteDomains(domains, localBook, row);
      const count = await this.entryCounts
        .recalculate(row)
        .catch((error) =>
          console.warn(`Could not recalculate entry count for catalog row ${row}:`, error),
        );
      if (typeof count === 'number') {
        this.bookInfo.update(book => book ? { ...book, count } : book);
      }
      await this.retrieveDomains(row);
    } catch (error: unknown) {
      if (requestId !== this.loadRequestId) return;
      const message = error instanceof Error ? error.message : 'Failed to refresh book data.';
      if (localBook?.syncStatus === 'synced') {
        this.globalMessageService.showInfo(this.transloco.translate('BOOK_DETAIL.SESSION_EXPIRED'));
      } else {
        this.globalMessageService.showError(message);
      }
    }
  }

  private async fetchRemoteDomains(row: number) {
    const response = await this.bookDriveRepository.getBookInfo(row);
    if (response.status !== 'success' || !Array.isArray(response.data?.domains)) {
      throw new Error(response.message || 'Failed to load domain sheets.');
    }
    return response.data;
  }

  private applyRemoteDomains(
    data: Awaited<ReturnType<DomainDataService['fetchRemoteDomains']>>,
    localBook: BookRecord | null | undefined,
    row: number,
  ): void {
    // The ID tab only describes the book's content; its identity (catalog id and row) is
    // owned by the master catalog, so the requested row and the local id always win.
    const remoteBook = data.id?.id ? data.id : undefined;
    const base = localBook ?? remoteBook;
    this.bookInfo.set(base ? { ...base, ...remoteBook, id: localBook?.id || base.id, row } : null);
    this.domainsInfo.set(
      data.domains.map((sheet) => ({
        id: sheet.id,
        index: sheet.index,
        count: sheet.count,
      })),
    );
  }

  /**
   * Manually re-downloads book info and every domain, overwriting local data
   * (including unsynced changes). Runs in the background; progress is shown by the sync indicator.
   */
  async overwriteFromServer(row: number): Promise<void> {
    if (this.isOverwriting() || this.configService.isLocalSampleDataEnabled()) return;
    this.isOverwriting.set(true);
    const requestId = this.loadRequestId;
    try {
      if (this.usesBackend) {
        await this.refreshBackendDomains(row, this.bookInfo(), requestId);
        return;
      }
      const domains = await this.fetchRemoteDomains(row);
      if (requestId === this.loadRequestId) this.applyRemoteDomains(domains, this.bookInfo(), row);
      const toDownload = domains.domains.filter(
        (domain) => LOCAL_SAMPLE_DOMAIN_TABLES[domain.id] && DOMAIN_REPOSITORIES[domain.id],
      );
      await this.downloadDomains(row, toDownload, true);
    } catch (error: unknown) {
      this.globalMessageService.showError(
        error instanceof Error ? error.message : 'Failed to refresh book data.',
      );
    } finally {
      this.isOverwriting.set(false);
    }
  }

  async createDomain(row: number, domainName: string, headers: string[]): Promise<void> {
    console.log('Creating domain for row:', row);
    if (row < 2) {
      throw new Error('Invalid row number.');
    }
    this.isLoading.set(true);
    const operation = this.globalLoadingService.begin();
    try {
      const response = await this.gasDomainAPI.createDomain(row, domainName, headers);
      if (response.status !== 'success') {
        throw new Error(response.message || 'Failed to create domain sheet.');
      }

      const createdSheet = response.data?.createdSheet?.trim();
      if (!createdSheet) {
        throw new Error('The server did not return the created domain sheet name.');
      }

      this.domainsInfo.update((domains) => {
        if (domains.some((domain) => domain.id === createdSheet)) {
          return domains;
        }

        const index = Math.max(-1, ...domains.map((domain) => domain.index)) + 1;
        return [...domains, { id: createdSheet, index, count: 0 }];
      });
    } finally {
      this.isLoading.set(false);
      this.globalLoadingService.end(operation);
    }
  }

  async countLocalDomainRecords(bookId: string, domainName: string): Promise<number> {
    const tableName = LOCAL_SAMPLE_DOMAIN_TABLES[domainName];
    if (!tableName) return 0;
    return this.localDBService.indexedDB.table(tableName).where('bookId').equals(bookId).count();
  }

  watchLocalDomainRecords(bookId: string, domainName: string, update: (count: number) => void) {
    const tableName = LOCAL_SAMPLE_DOMAIN_TABLES[domainName];
    if (!tableName) return null;
    return liveQuery(() =>
      this.localDBService.indexedDB.table(tableName).where('bookId').equals(bookId).count(),
    ).subscribe({
      next: update,
      error: (error) =>
        this.globalMessageService.showError(
          error instanceof Error ? error.message : 'Failed to watch local domain records.',
        ),
    });
  }

  async deleteDomain(row: number, bookId: string, domainName: string): Promise<void> {
    const tableName = LOCAL_SAMPLE_DOMAIN_TABLES[domainName];
    if (!tableName) throw new Error(`Unsupported domain: ${domainName}`);

    if (!this.configService.isLocalSampleDataEnabled()) {
      const response = await this.gasDomainAPI.deleteDomain(row, domainName);
      if (response.status !== 'success') {
        throw new Error(response.message || 'Failed to delete domain sheet.');
      }
    }

    const database = this.localDBService.indexedDB;
    const tables: Table[] = [database.table(tableName), database.pendingDomainWrites];
    if (domainName === 'INDEX') tables.push(database.tags);
    if (domainName === 'CONCEPTS') tables.push(database.conceptCategories);
    if (domainName === 'QUESTIONS') tables.push(database.questionAttempts);

    await database.transaction('rw', tables, async () => {
      await database.table(tableName).where('bookId').equals(bookId).delete();
      await database.pendingDomainWrites
        .where('bookId')
        .equals(bookId)
        .filter((write) => write.domain === domainName)
        .delete();

      if (domainName === 'INDEX') {
        await database.tags.where('bookId').equals(bookId).delete();
      } else if (domainName === 'CONCEPTS') {
        await database.conceptCategories.where('bookId').equals(bookId).delete();
      } else if (domainName === 'QUESTIONS') {
        await database.questionAttempts.where('bookId').equals(bookId).delete();
      }
    });

    this.domainsInfo.update((domains) => domains.filter((domain) => domain.id !== domainName));
  }

  async retrieveDomains(row: number): Promise<void> {
    const outdatedDomains = await this.findOutdatedDomains();
    if (outdatedDomains.length === 0) return;
    await this.downloadDomains(row, outdatedDomains, false);
  }

  private async downloadDomains(
    row: number,
    domains: DomainInfo[],
    overwrite: boolean,
  ): Promise<void> {
    const total = domains.reduce((sum, domain) => sum + domain.count, 0);
    const operation = this.backgroundRetrieval.begin(total);
    this.globalMessageService.showInfo(
      this.transloco.translate('BOOK_DETAIL.BACKGROUND_RETRIEVAL.STARTED', { count: total }),
    );
    const failedDomains: string[] = [];
    try {
      for (const domain of domains) {
        try {
          const repository = this.injector.get(DOMAIN_REPOSITORIES[domain.id]);
          const onPage = (retrieved: number) => operation.progress(retrieved);
          if (overwrite) {
            await repository.overwriteFromServer(row, domain.count, onPage);
          } else {
            await repository.getDomain(row, domain.count, onPage);
          }
          if (domain.id === 'INDEX') {
            await this.tagPickerService.loadBookTagsByRow(row);
          }
        } catch (error: unknown) {
          console.error(`Failed to retrieve domain ${domain.id}`, error);
          failedDomains.push(domain.id);
        }
      }
    } finally {
      operation.end();
    }

    if (failedDomains.length > 0) {
      this.globalMessageService.showError(
        this.transloco.translate('BOOK_DETAIL.BACKGROUND_RETRIEVAL.FAILED', {
          domains: failedDomains.join(', '),
        }),
      );
    } else {
      this.globalMessageService.showSuccess(
        this.transloco.translate('BOOK_DETAIL.BACKGROUND_RETRIEVAL.COMPLETED'),
      );
    }
  }

  /** Domains whose LocalDB record count differs from the count reported by the server. */
  private async findOutdatedDomains(): Promise<DomainInfo[]> {
    const database = this.localDBService.indexedDB;
    const bookId = this.bookInfo()?.id;
    const outdated: DomainInfo[] = [];
    for (const domain of this.domainsInfo()) {
      const tableName = LOCAL_SAMPLE_DOMAIN_TABLES[domain.id];
      if (!tableName || !DOMAIN_REPOSITORIES[domain.id]) continue;
      const localCount = bookId
        ? await database.table(tableName).where('bookId').equals(bookId).count()
        : 0;
      if (localCount !== domain.count) outdated.push(domain);
    }
    return outdated;
  }
}
