import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { liveQuery } from 'dexie';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalDBService } from '../../../shared/local-db/local-db.service';
import { BackgroundRetrievalService } from '../../services/sync/background-retrieval.service';
import { ConfigService } from '../../services/config/config.service';
import { USE_BACKEND_DOMAIN_API } from '../../infrastructure/be-api/be-domain-mode';

interface UnsyncedItem {
  id: string;
  bookId?: string;
  domain?: string;
  title: string;
  status: 'pending' | 'error';
}

const DOMAIN_BY_TABLE: Record<string, string> = {
  indexes: 'INDEX',
  quotes: 'QUOTES',
  concepts: 'CONCEPTS',
  passages: 'PASSAGES',
  characters: 'CHARACTER',
  glossary: 'GLOSARY',
  places: 'PLACES',
  relations: 'RELATIONS',
  associations: 'ASSOCIATIONS',
  bookEvents: 'BOOK_EVENTS',
  questions: 'QUESTIONS',
  notes: 'NOTES',
};

@Component({
  selector: 'app-sync',
  standalone: true,
  imports: [RouterLink, TranslocoPipe],
  templateUrl: './sync.component.html',
  styleUrl: './sync.component.css',
})
export class SyncComponent {
  private readonly database = inject(LocalDBService).indexedDB;
  private readonly config = inject(ConfigService);
  private readonly usesBackend = inject(USE_BACKEND_DOMAIN_API);
  readonly isRechecking = signal(false);
  readonly unsyncedCount = signal(0);
  readonly unsyncedItems = signal<UnsyncedItem[]>([]);
  readonly listOpen = signal(false);

  constructor() {
    const subscription = liveQuery(() => this.scanUnsynced()).subscribe({
      next: ({ count, items }) => {
        this.unsyncedCount.set(count);
        this.unsyncedItems.set(items);
      },
      error: (error) => console.error('Failed to recount synchronization status:', error),
    });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  private readonly backgroundRetrieval = inject(BackgroundRetrievalService);
  readonly isRetrieving = this.backgroundRetrieval.isRetrieving;
  readonly retrievingCount = this.backgroundRetrieval.remaining;

  readonly badgeText = computed(() => {
    const count = this.isRetrieving() ? this.retrievingCount() : this.unsyncedCount();
    return count > 99 ? '99+' : String(count);
  });

  readonly statusKey = computed(() =>
    this.isRetrieving()
      ? 'NAV.SYNC.RETRIEVING'
      : this.unsyncedCount() > 0
        ? 'NAV.SYNC.PENDING'
        : 'NAV.SYNC.UP_TO_DATE',
  );

  readonly statusCount = computed(() =>
    this.isRetrieving() ? this.retrievingCount() : this.unsyncedCount(),
  );

  async recheck(): Promise<void> {
    if (this.isRechecking()) return;
    this.isRechecking.set(true);
    try {
      const result = await this.scanUnsynced();
      this.unsyncedCount.set(result.count);
      this.unsyncedItems.set(result.items);
    } catch (error) {
      console.error('Failed to recount synchronization status:', error);
    } finally {
      this.isRechecking.set(false);
    }
  }

  async toggleList(): Promise<void> {
    this.listOpen.update((open) => !open);
    if (this.listOpen()) await this.recheck();
  }

  closeList(): void {
    this.listOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeList();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('app-sync')) {
      this.closeList();
    }
  }

  itemLink(item: UnsyncedItem): string[] {
    return ['/catalog', item.bookId ?? item.id];
  }

  itemQueryParams(item: UnsyncedItem): Record<string, string> | null {
    return item.domain ? { domain: item.domain, entry: item.id } : null;
  }

  private async scanUnsynced(): Promise<{ count: number; items: UnsyncedItem[] }> {
    if (this.config.isLocalSampleDataEnabled()) return { count: 0, items: [] };
    const results = await Promise.all(
      this.database.tables.map(async (table) => {
        const unsynced = table.toCollection().filter((record) => {
          const status = (record as { syncStatus?: string }).syncStatus;
          return status === 'pending' || status === 'error';
        });
        const [count, records] = await Promise.all([unsynced.count(), unsynced.limit(5).toArray()]);
        return { table: table.name, count, records };
      }),
    );
    const feedItems: UnsyncedItem[] = [];
    if (this.usesBackend) {
      const feedWrites = await this.database.pendingBackendFeedWrites.toArray();
      const grouped = new Map<string, (typeof feedWrites)[number]>();
      for (const write of feedWrites) {
        const key = JSON.stringify([write.bookId, write.domain, write.entryId]);
        const current = grouped.get(key);
        if (!current || write.blocked) grouped.set(key, write);
      }
      for (const write of grouped.values()) {
        const tableName = Object.entries(DOMAIN_BY_TABLE)
          .find(([, domain]) => domain === write.domain)?.[0];
        const row = tableName
          ? await this.database.table<Record<string, unknown>, [string, string]>(tableName)
              .get([write.bookId, write.entryId])
          : undefined;
        if (row?.['syncStatus'] === 'pending' || row?.['syncStatus'] === 'error') continue;
        feedItems.push({
          id: write.entryId,
          bookId: write.bookId,
          domain: write.domain,
          title: row && tableName ? this.itemTitle(tableName, row) : write.entryId,
          status: write.blocked ? 'error' : 'pending',
        });
      }
    }
    const count = results.reduce((total, result) => total + result.count, 0) + feedItems.length;
    const items = [...results
      .flatMap(({ table, records }) =>
        records.map((record) => {
          const row = record as Record<string, unknown>;
          return {
            id: String(row['id'] ?? ''),
            bookId: typeof row['bookId'] === 'string' ? row['bookId'] : undefined,
            domain: DOMAIN_BY_TABLE[table],
            title: this.itemTitle(table, row),
            status: row['syncStatus'] as 'pending' | 'error',
          };
        }),
      ), ...feedItems]
      .filter((item) => !!item.id)
      .slice(0, 5);
    return { count, items };
  }

  private itemTitle(table: string, record: Record<string, unknown>): string {
    if (table === 'books') return String(record['name'] ?? record['id'] ?? '');
    for (const field of ['title', 'name', 'term', 'quote', 'question', 'event', 'id']) {
      const value = record[field];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return '';
  }
}
