import { PAGE_SIZE } from '../../../../core/infrastructure/google-drive/google-domain-api.service';
import { BookRecord, getBookThema } from '../models/book-item.model';
import { GoogleAuthService } from '../../../authentication/services/google-auth-service';
import { ConfigService } from '../../../../core/services/config/config.service';
import { GlobalLoadingService } from '../../../../core/services/loading/global-loading.service';
import { PermissionService } from '../../../../core/services/permission/permission.service';
import { StudySearchService } from '../../../../core/services/search/study-search.service';
import { matchesStudySearch, parseStudySearch } from '../../../../shared/utils/study-search';
import { BookDriveRepository } from './book-drive-repository';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { LanguageService } from '../../../../shared/language/language.service';
import { Status } from '../../../domain/shared/model/domain-shared-model';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { BookEntryCountService } from './book-entry-count.service';
import { DOCUMENT } from '@angular/common';
import { BOOK_ENTRY_COUNT_UPDATED_EVENT } from './book-entry-count.events';

const CONTENT_SEARCH_TERMS: Record<string, string[]> = {
  indexes: ['index', 'índice'],
  concepts: ['concepts', 'conceptos'],
  quotes: ['quotes', 'citas'],
  passages: ['passages', 'pasajes'],
  characters: ['character', 'characters', 'personaje', 'personajes'],
  places: ['places', 'lugar', 'lugares'],
  bookEvents: ['book events', 'events', 'eventos'],
  relations: ['relations', 'relationships', 'relaciones'],
  associations: ['associations', 'asociaciones'],
  glossary: ['glossary', 'glosario'],
  notes: ['notes', 'notas'],
  questions: ['questions', 'preguntas'],
  tags: ['tags', 'etiquetas'],
};

@Injectable({
  providedIn: 'root',
})
export class BookService {
  private authService = inject(GoogleAuthService);
  private configService = inject(ConfigService);
  private globalLoadingService = inject(GlobalLoadingService);
  private permissionService = inject(PermissionService);

  private bookDriveRepository = inject(BookDriveRepository);
  private localDBService = inject(LocalDBService);
  private languageService = inject(LanguageService);
  private readonly entryCounts = inject(BookEntryCountService);

  // State Signals
  readonly items = signal<BookRecord[]>([]);
  readonly selectedSubject = signal<string>('ALL');
  readonly searchQuery = inject(StudySearchService).query;
  readonly showStudyingOnly = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly catalogSyncMode = signal<'download' | 'merge' | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly lastSyncedAt = signal<string | null>(null);
  readonly recentlyAddedId = signal<string | null>(null);
  private readonly relatedMatches = signal({ query: '', rows: new Set<number>() });

  // Computed Derived State
  readonly filteredItems = computed(() => {
    const list = this.items();
    const subject = this.selectedSubject();
    const query = this.searchQuery().toLowerCase().trim();
    const studyingOnly = this.showStudyingOnly();
    const related = this.relatedMatches();

    return list.filter((item) => {
      const thema = getBookThema(item);
      const matchesSubject = subject === 'ALL' || thema.mainSubject === subject;
      const matchesActive = !studyingOnly || item.studying;
      const matchesQuery =
        !query ||
        (related.query === query && related.rows.has(item.row)) ||
        matchesStudySearch(
          query,
          [
            item.name,
            thema.mainSubject,
            ...thema.additionalSubjects,
            ...thema.qualifiers,
            item.author,
            item.description ?? '',
            item.source ?? '',
          ],
          [],
          { book: item.name, author: item.author },
        );

      return matchesSubject && matchesActive && matchesQuery;
    });
  });

  readonly stats = computed(() => {
    const all = this.items();

    let total = 0;
    let active = 0;
    let pendingSync = 0;

    const subjects: Record<string, number> = {};

    for (const item of all) {
      total++;
      if (item.studying) active++;
      if (item.syncStatus === 'pending' || item.syncStatus === 'error') pendingSync++;
      const subjectKey = getBookThema(item).mainSubject || 'Unclassified';
      subjects[subjectKey] = (subjects[subjectKey] || 0) + 1;
    }

    return {
      total,
      active,
      pendingSync,
      subjects, // This contains your dynamic counts per subject
    };
  });

  constructor() {
    const view = inject(DOCUMENT).defaultView;
    const countUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ bookId: string; count: number }>).detail;
      if (!detail) return;
      this.items.update((items) =>
        items.map((item) => (item.id === detail.bookId ? { ...item, count: detail.count } : item)),
      );
    };
    view?.addEventListener(BOOK_ENTRY_COUNT_UPDATED_EVENT, countUpdated);

    effect((onCleanup) => {
      const query = this.searchQuery().toLowerCase().trim();
      const items = this.items();
      if (!query || items.length === 0) return;

      let active = true;
      const timer = setTimeout(() => {
        void this.loadRelatedMatches(query).then(
          (rows) => {
            if (active) this.relatedMatches.set({ query, rows });
          },
          () => {
            if (active) this.relatedMatches.set({ query, rows: new Set<number>() });
          },
        );
      }, 250);
      onCleanup(() => {
        active = false;
        clearTimeout(timer);
      });
    });

    effect(() => {
      const localSampleDataEnabled = this.configService.localSampleDataEnabled();
      if (localSampleDataEnabled) {
        this.permissionService.setRole('admin');
        void this.loadLocalSampleData();
        return;
      }
      void this.loadFromLocal();
    });

    if (!this.configService.isLocalSampleDataEnabled()) {
      void this.init();
    }
  }

  private async loadRelatedMatches(query: string): Promise<Set<number>> {
    const matches = new Set<number>();
    const search = parseStudySearch(query);
    const bookByRow = new Map(this.items().map((item) => [item.row, item]));
    const bookById = new Map(this.items().map((item) => [item.id, item]));
    const tables = (this.localDBService.indexedDB.tables ?? []).filter((table) =>
      Object.hasOwn(CONTENT_SEARCH_TERMS, table.name),
    );
    await Promise.all(
      tables.map(async (table) => {
        const rows = (await table.toArray()) as Record<string, unknown>[];
        for (const row of rows) {
          const storedRow = Number(row['bookRow'] ?? row['row']);
          const book = bookById.get(String(row['bookId'] ?? '')) ?? bookByRow.get(storedRow);
          const bookRow = book?.row ?? storedRow;
          const thema = book ? getBookThema(book) : getBookThema({});
          const fields = Object.values(row).flatMap((value) =>
            typeof value === 'string'
              ? [value]
              : Array.isArray(value)
                ? value.filter((entry): entry is string => typeof entry === 'string')
                : [],
          );
          const tags = table.name === 'tags' ? [row['name']] : row['tags'];
          if (
            matchesStudySearch(
              search,
              [
                ...fields,
                ...CONTENT_SEARCH_TERMS[table.name],
                book?.name,
                book?.author,
                thema.mainSubject,
                ...thema.additionalSubjects,
                ...thema.qualifiers,
              ],
              tags,
              { book: book?.name, author: book?.author, contributor: row['contributor'] },
            )
          ) {
            if (Number.isFinite(bookRow)) matches.add(bookRow);
          }
        }
      }),
    );
    return matches;
  }

  async init(): Promise<void> {
    if (this.configService.isLocalSampleDataEnabled()) {
      await this.loadLocalSampleData();
    } else {
      await this.loadFromLocal();
    }
  }

  private async loadLocalSampleData(): Promise<void> {
    this.isLoading.set(true);
    try {
      await this.localDBService.seedLocalSampleData();
      await this.loadFromLocal();
    } catch (err) {
      this.errorMessage.set('BOOK.ERRORS.syncFailed');
      console.error('Failed to load LocalSampleData:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  /**
   * Load stored items from IndexedDB
   */
  async loadFromLocal(): Promise<void> {
    this.isLoading.set(true);
    try {
      const localItems = await this.removeSyncedBookDuplicates();
      this.items.set(localItems);
    } catch (err) {
      console.error('Failed to load books from IndexedDB:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  async cacheBackendCopy(book: BookRecord): Promise<void> {
    if (!book.id || !Number.isInteger(book.row) || book.row < 1) {
      throw new Error('The returned personal book is missing its ID or row.');
    }
    await this.localDBService.indexedDB.books.put(book);
    this.items.update((items) => [...items.filter((item) => item.id !== book.id), book]);
  }

  private async removeSyncedBookDuplicates(): Promise<BookRecord[]> {
    const table = this.localDBService.indexedDB.books;
    const books = await table.toArray();
    const syncedKeys = new Set(
      books
        .filter((book) => book.syncStatus === 'synced')
        .map((book) => this.bookDuplicateKey(book)),
    );
    const staleIds = books
      .filter((book) => book.syncStatus !== 'synced' && syncedKeys.has(this.bookDuplicateKey(book)))
      .map((book) => book.id);
    if (staleIds.length) {
      await this.localDBService.indexedDB.transaction('rw', table, async () => {
        await Promise.all(staleIds.map((id) => table.delete(id)));
      });
      return books.filter((book) => !staleIds.includes(book.id));
    }
    return books;
  }

  private bookDuplicateKey(book: BookRecord): string {
    return JSON.stringify([
      book.name.trim().toLocaleLowerCase(),
      book.author.trim().toLocaleLowerCase(),
      book.isbn.trim(),
      book.row,
    ]);
  }

  /**
   * Synchronizes the book catalog from Google Drive.
   */
  async syncFromRemote(): Promise<void> {
    if (this.configService.isLocalSampleDataEnabled() || this.catalogSyncMode()) {
      return;
    }

    if (!this.authService.isSignedIn()) {
      this.errorMessage.set('BOOK.ERRORS.authRequired');
      console.warn('Sync aborted: User is not authenticated with Google.');
      return;
    }

    this.catalogSyncMode.set('download');
    const operation = this.globalLoadingService.begin();
    this.isLoading.set(true);
    this.errorMessage.set(null);
    try {
      // Clear ALL local data before syncing from remote
      await this.localDBService.clearAllTables();
      this.items.set([]);

      let page = 1;
      let totalPages = 1;

      while (page <= totalPages) {
        const response = await this.bookDriveRepository.getBooks(page, PAGE_SIZE);
        const message = typeof response.message === 'string' ? response.message : '';
        if (
          response.status === Status.ERROR &&
          message.includes('Invalid or expired Google token')
        ) {
          console.warn('Google token expired; logging the user out.');
          await this.authService.logout();
        }

        if (response.status !== 'success' || !Array.isArray(response.data.rows)) {
          throw new Error(message || 'BOOK.ERRORS.malformedBook');
        }
        //progressively update the items signal with each page of data
        this.items.update((items) => [...items, ...response.data.rows]);
        //remove loading after first page successfuly retrieved
        this.globalLoadingService.end(operation);
        this.isLoading.set(false);
        totalPages = response.data.totalPages;
        page++;
      }

      this.lastSyncedAt.set(new Date().toLocaleTimeString());

      //save all items in IndexedDB
      await this.localDBService.indexedDB.transaction(
        'rw',
        this.localDBService.indexedDB.books,
        async () => {
          await this.localDBService.indexedDB.books.bulkPut(this.items());
        },
      );
      await this.entryCounts.recalculateBooks(this.items().map((book) => book.row));
      this.items.set(await this.localDBService.indexedDB.books.toArray());
    } catch (err: unknown) {
      this.errorMessage.set('BOOK.ERRORS.syncFailed');
      console.warn('Sync from remote failed; maintaining local cache:', err);
    } finally {
      this.globalLoadingService.end(operation);
      this.isLoading.set(false);
      this.catalogSyncMode.set(null);
    }
  }

  async mergeFromRemote(): Promise<void> {
    if (this.configService.isLocalSampleDataEnabled() || this.catalogSyncMode()) return;
    if (!this.authService.isSignedIn()) {
      this.errorMessage.set('BOOK.ERRORS.authRequired');
      return;
    }

    this.catalogSyncMode.set('merge');
    this.isLoading.set(true);
    this.errorMessage.set(null);
    try {
      const database = this.localDBService.indexedDB;
      const initialBooks = await database.books.toArray();
      const initialById = new Map(initialBooks.map((book) => [book.id, JSON.stringify(book)]));
      const remoteBooks: BookRecord[] = [];
      let totalPages = 1;
      for (let page = 1; page <= totalPages; page++) {
        const response = await this.bookDriveRepository.getBooks(page, PAGE_SIZE);
        const message = typeof response.message === 'string' ? response.message : '';
        if (
          response.status === Status.ERROR &&
          message.includes('Invalid or expired Google token')
        ) {
          await this.authService.logout();
        }
        if (
          response.status !== Status.SUCCESS ||
          !response.data ||
          !Array.isArray(response.data.rows) ||
          !Number.isInteger(response.data.totalPages) ||
          response.data.totalPages < 0 ||
          response.data.rows.some((book) => !book.id)
        ) {
          throw new Error(message || 'BOOK.ERRORS.malformedBook');
        }
        remoteBooks.push(...response.data.rows);
        totalPages = response.data.totalPages;
      }

      const { merged, skipped } = await database.transaction('rw', database.books, async () => {
        const currentBooks = await database.books.toArray();
        const currentById = new Map(currentBooks.map((book) => [book.id, JSON.stringify(book)]));
        const unchanged = remoteBooks.filter(
          (book) => currentById.get(book.id) === initialById.get(book.id),
        );
        await database.books.bulkPut(unchanged);
        return {
          merged: await database.books.toArray(),
          skipped: remoteBooks.length - unchanged.length,
        };
      });
      this.items.set(merged);
      await this.entryCounts.recalculateBooks(this.items().map((book) => book.row));
      this.items.set(await database.books.toArray());
      this.lastSyncedAt.set(new Date().toLocaleTimeString());
      if (skipped > 0) this.errorMessage.set('BOOK.ERRORS.catalogSyncChanged');
    } catch (error: unknown) {
      this.errorMessage.set('BOOK.ERRORS.syncFailed');
      console.error('Catalog sync from remote failed:', error);
    } finally {
      this.isLoading.set(false);
      this.catalogSyncMode.set(null);
    }
  }

  /**
   * HTTP POST: Optimistically save or update an item locally and push to Google Sheets
   */
  async saveItem(
    itemInput: Omit<BookRecord, 'updatedAt'>,
    isEdit: boolean,
    originalId?: string, // Pass original ID to handle primary key renames during edits
  ): Promise<void> {
    const now = new Date().toISOString();
    const item: BookRecord = {
      ...itemInput,
      updatedAt: now,
      syncStatus: 'pending',
    };

    const operation = this.globalLoadingService.begin();

    try {
      if (this.configService.isLocalSampleDataEnabled()) {
        const database = this.localDBService.indexedDB;
        const table = database.books;
        const localItem = await database.transaction('rw', [table, database.metadata], async () => {
          const localItems = await table.toArray();
          if (
            (!isEdit || (originalId && originalId !== item.id)) &&
            localItems.some((book) => book.id === item.id)
          ) {
            throw new Error('BOOK.ERRORS.duplicateBookId');
          }
          const existing = localItems.find((book) => book.id === (originalId ?? item.id));
          const metadata = await database.metadata.get('sample-data-seeded');
          const lastRow = Math.max(
            metadata?.lastBookRow ?? 0,
            ...localItems.map((book) => book.row),
          );
          const savedItem: BookRecord = {
            ...item,
            row: existing?.row ?? lastRow + 1,
            syncStatus: 'synced',
          };
          if (isEdit && originalId && originalId !== savedItem.id) {
            await table.delete(originalId);
          }
          await table.put(savedItem);
          if (!existing) {
            await database.metadata.put({ key: 'sample-data-seeded', lastBookRow: savedItem.row });
          }
          return savedItem;
        });
        this.items.update((items) => [
          ...items.filter((book) => book.id !== localItem.id && book.id !== originalId),
          localItem,
        ]);
        await this.languageService.remember(localItem.language);
        return;
      }
      // Delete item in update local
      if (isEdit && originalId) {
        await this.deleteItem(originalId);
      }
      // Save or update the item locally
      await this.localDBService.indexedDB.books.put(item);
      // Push the item to server
      const createResponse = await this.bookDriveRepository.createItem(item);
      // Merge server response with local item to create a synced item
      const syncedItem: BookRecord = {
        ...item,
        id: createResponse.data?.id ?? item.id,
        row: createResponse.data?.row ?? item.row,
        externalId: createResponse.data?.externalId ?? item.externalId,
        version: createResponse.data?.version ?? item.version,
        score: createResponse.data?.score ?? item.score,
        syncStatus: 'synced',
        updatedAt: createResponse.data?.updatedAt ?? item.updatedAt,
      };
      await this.localDBService.indexedDB.transaction(
        'rw',
        this.localDBService.indexedDB.books,
        async () => {
          if (syncedItem.id !== item.id) {
            await this.localDBService.indexedDB.books.delete(item.id);
          }
          await this.localDBService.indexedDB.books.put(syncedItem);
        },
      );
      await this.languageService.remember(syncedItem.language);

      // Return a new array: mutating in place would not notify the signal
      this.items.update((items) =>
        items.some((i) => i.id === syncedItem.id)
          ? items
              .filter((i) => i.id !== item.id || i.id === syncedItem.id)
              .map((i) => (i.id === syncedItem.id ? syncedItem : i))
          : [...items.filter((i) => i.id !== item.id), syncedItem],
      );
    } finally {
      this.globalLoadingService.end(operation);
    }
  }

  /**
   * Toggle the studying status of a book item
   */
  async toggleStudying(item: BookRecord): Promise<void> {
    const updated: BookRecord = {
      ...item,
      studying: !item.studying,
    };
    await this.saveItem(updated, true);
  }

  /**
   * HTTP POST: Delete the item on the server, then remove it locally only if that succeeded
   */
  async deleteBookRecord(item: BookRecord): Promise<boolean> {
    if (this.configService.isLocalSampleDataEnabled()) {
      await this.deleteItem(item.id);
      return true;
    }
    if (!this.authService.isSignedIn()) {
      this.errorMessage.set('BOOK.ERRORS.authRequired');
      return false;
    }
    if (this.isLoading()) return false;

    const operation = this.globalLoadingService.begin();
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const response = await this.bookDriveRepository.deleteItem(item);
      if (response.status !== Status.SUCCESS) {
        throw new Error(response.message || 'BOOK.ERRORS.deleteItemFailed');
      }
      await this.deleteItem(item.id);
      return true;
    } catch (error: unknown) {
      console.error('Delete book item request failed:', error);
      this.errorMessage.set(
        error instanceof Error && error.message ? error.message : 'BOOK.ERRORS.deleteItemFailed',
      );
      return false;
    } finally {
      this.isLoading.set(false);
      this.globalLoadingService.end(operation);
    }
  }

  /**
   * Delete item locally from IndexedDB
   */
  async deleteItem(id: string): Promise<void> {
    await this.localDBService.indexedDB.books.delete(id);
    this.items.update((list) => list.filter((i) => i.id !== id));
  }

  // Filter modifiers
  setSubject(subject: string): void {
    this.selectedSubject.set(subject);
  }

  setSearchQuery(query: string): void {
    this.searchQuery.set(query);
  }

  setShowStudyingOnly(show: boolean): void {
    this.showStudyingOnly.set(show);
  }

  /**
   * Removes an item from the local reactive state array by its ID
   */
  private removeLocalItemInState(idToRemove: string): void {
    this.items.update((currentItems) => currentItems.filter((item) => item.id !== idToRemove));
  }
}
