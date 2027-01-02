import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DestroyRef, effect, inject, Injectable } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { GoogleAuthService } from '../../../features/authentication/services/google-auth-service';
import { DomainName } from '../../../features/catalog/book-detail/models/domain-sheet-config';
import { Domain, feedStateToRaw } from '../../../features/domain/shared/model/domain-shared-model';
import { ConfigService } from '../../services/config/config.service';
import { GlobalMessageService } from '../../services/global-message.service';
import { LocalDBService, PendingBackendFeedWrite } from '../../../shared/local-db/local-db.service';
import { backendDomainVersionKey } from './be-domain-version';
import { BeCsrfService } from './be-csrf.service';

interface FeedSyncResult {
  mutationId: string;
  status: 'applied' | 'alreadyApplied' | 'conflict' | 'notFound' | 'forbidden' | 'invalid';
  appliedFeedVersion?: number;
  code?: string;
}

interface FeedBatchItem {
  write: PendingBackendFeedWrite;
  sequence: number;
  expectedFeedVersion: number;
}

@Injectable({ providedIn: 'root' })
export class BeFeedSyncService {
  private readonly db = inject(LocalDBService).indexedDB;
  private readonly http = inject(HttpClient);
  private readonly auth = inject(GoogleAuthService);
  private readonly config = inject(ConfigService);
  private readonly csrf = inject(BeCsrfService);
  private readonly messages = inject(GlobalMessageService);
  private readonly transloco = inject(TranslocoService);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly destroyRef = inject(DestroyRef);
  private readonly owner = crypto.randomUUID();
  private readonly baseUrl = environment.backendApiUrl.replace(/\/+$/, '');
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private rerunRequested = false;

  constructor() {
    const resume = () => this.schedule(0);
    this.window?.addEventListener('online', resume);
    this.window?.addEventListener('sumaq-domain-write-completed', resume);
    this.destroyRef.onDestroy(() => {
      this.window?.removeEventListener('online', resume);
      this.window?.removeEventListener('sumaq-domain-write-completed', resume);
      if (this.timer) clearTimeout(this.timer);
    });
    effect(() => {
      this.auth.currentUser();
      this.config.localSampleDataEnabled();
      this.schedule(0);
    });
  }

  async update(
    domain: DomainName,
    tableName: string,
    bookId: string,
    entryId: string,
    changes: Record<string, unknown>,
  ): Promise<void> {
    const table = this.db.table<Domain, [string, string]>(tableName);
    const queue = this.db.pendingBackendFeedWrites;
    await this.db.transaction('rw', [table, queue], async () => {
      const current = await table.get([bookId, entryId]);
      if (!current) throw new Error(`Cannot update feed state for missing ${domain}/${entryId}.`);
      const updated = { ...current, ...changes };
      await table.put(updated);
      const raw = feedStateToRaw(updated);
      const feedState = Object.fromEntries(
        [
          'affinity',
          'forgotten',
          'recalled',
          'interval',
          'easeFactor',
          'complexity',
          'lastSeen',
          'lastReview',
        ].map((key) => [key, raw[key as keyof typeof raw] ?? null]),
      );
      await queue.add({
        mutationId: crypto.randomUUID(),
        bookId,
        domain,
        entryId,
        ownerEmail: this.email(),
        feedState,
      });
    });
    if (!this.email()) {
      this.messages.showError(
        this.transloco.translate('BOOK_DETAIL.FEED_SYNC_FAILED', {
          domain,
          id: entryId,
          reason: 'No active account; progress remains on this device.',
        }),
      );
    }
    this.schedule(250);
  }

  private email(): string | undefined {
    return this.auth.currentUser()?.email?.trim().toLowerCase() || undefined;
  }

  private schedule(delay: number): void {
    if (!this.baseUrl || this.destroyRef.destroyed) return;
    if (this.running && delay < 30_000) {
      this.rerunRequested = true;
      return;
    }
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.run().catch((error) => {
        console.error('Backend feed synchronization failed:', error);
        this.messages.showError(
          this.transloco.translate('BOOK_DETAIL.FEED_SYNC_FAILED', {
            domain: '',
            id: '',
            reason: error instanceof Error ? error.message : 'Synchronization failed.',
          }),
        );
        this.schedule(30_000);
      });
    }, delay);
  }

  private async run(): Promise<void> {
    if (
      this.running ||
      !this.email() ||
      this.config.isLocalSampleDataEnabled() ||
      this.window?.navigator.onLine === false
    )
      return;
    this.running = true;
    try {
      const locks = this.window?.navigator.locks;
      if (locks) {
        await locks.request('sumaq-backend-feed-sync', { ifAvailable: true }, async (lock) => {
          if (lock) await this.drain();
          else this.schedule(30_000);
        });
      } else if (await this.acquireLease()) {
        try {
          await this.drain(true);
        } finally {
          await this.releaseLease();
        }
      } else {
        this.schedule(30_000);
      }
    } finally {
      this.running = false;
      if (this.rerunRequested) {
        this.rerunRequested = false;
        this.schedule(0);
      }
    }
  }

  private async drain(renewLease = false): Promise<void> {
    while (this.email() && this.window?.navigator.onLine !== false) {
      if (renewLease && !(await this.acquireLease())) return;
      const writes = await this.db.pendingBackendFeedWrites.orderBy('sequence').toArray();
      const blockedKeys = new Set<string>();
      const batch: FeedBatchItem[] = [];
      for (const write of writes) {
        const key = JSON.stringify([write.bookId, write.domain, write.entryId]);
        if (blockedKeys.has(key)) continue;
        blockedKeys.add(key);
        if (
          !write.blocked &&
          write.ownerEmail === this.email() &&
          (!batch.length || batch[0].write.bookId === write.bookId)
        ) {
          const version = await this.db.metadata.get(
            backendDomainVersionKey(write.bookId, write.domain, write.entryId),
          );
          const expected = write.expectedFeedVersion ?? version?.feedVersion;
          if (expected !== undefined) {
            if (write.sequence === undefined || !Number.isSafeInteger(expected) || expected < 0) {
              throw new Error(`Invalid feed queue version for ${write.domain}/${write.entryId}.`);
            }
            batch.push({ write, sequence: write.sequence, expectedFeedVersion: expected });
            if (batch.length === 50) break;
          }
        }
      }
      if (!batch.length) return;
      await this.deliver(batch);
    }
  }

  private async deliver(batch: FeedBatchItem[]): Promise<void> {
    await this.db.transaction('rw', this.db.pendingBackendFeedWrites, async () => {
      for (const item of batch) {
        if (item.write.expectedFeedVersion === undefined) {
          await this.db.pendingBackendFeedWrites.update(item.sequence, {
            expectedFeedVersion: item.expectedFeedVersion,
          });
        }
      }
    });
    const response = await firstValueFrom(
      this.http
        .post<{ status: string; data: { items: FeedSyncResult[] } }>(
          `${this.baseUrl}/api/v1/catalog/${encodeURIComponent(batch[0].write.bookId)}/domain-entries/feed-state:sync`,
          {
            items: batch.map(({ write, expectedFeedVersion }) => ({
              mutationId: write.mutationId,
              domainType: write.domain,
              id: write.entryId,
              expectedFeedVersion,
              feedState: write.feedState,
            })),
          },
          { withCredentials: true, headers: this.csrf.headers() },
        )
        .pipe(timeout(30_000)),
    );
    const results = response?.data?.items;
    if (
      response?.status !== 'success' ||
      !Array.isArray(results) ||
      results.length !== batch.length
    ) {
      throw new Error('Invalid backend feed synchronization response.');
    }
    if (batch.some(({ write }) => this.email() !== write.ownerEmail)) {
      throw new Error('The active account changed during feed synchronization.');
    }
    const byMutation = new Map(results.map((result) => [result.mutationId, result]));
    if (
      byMutation.size !== batch.length ||
      batch.some(({ write }) => !byMutation.has(write.mutationId))
    ) {
      throw new Error('Invalid backend feed synchronization results.');
    }
    for (const result of results) {
      if (result.status === 'applied' || result.status === 'alreadyApplied') {
        if (!Number.isSafeInteger(result.appliedFeedVersion) || result.appliedFeedVersion! < 0) {
          throw new Error('The backend did not return an applied feed version.');
        }
      } else if (!['conflict', 'notFound', 'forbidden', 'invalid'].includes(result.status)) {
        throw new Error('The backend returned an unknown feed synchronization status.');
      }
    }
    const failures: { write: PendingBackendFeedWrite; reason: string }[] = [];
    await this.db.transaction(
      'rw',
      [this.db.metadata, this.db.pendingBackendFeedWrites],
      async () => {
        for (const { write, sequence } of batch) {
          const result = byMutation.get(write.mutationId)!;
          if (result.status !== 'applied' && result.status !== 'alreadyApplied') {
            const reason = `${result.status}${result.code ? `: ${result.code}` : ''}`;
            await this.db.pendingBackendFeedWrites.update(sequence, { blocked: reason });
            failures.push({ write, reason });
            continue;
          }
          const key = backendDomainVersionKey(write.bookId, write.domain, write.entryId);
          const current = await this.db.metadata.get(key);
          if (!current)
            throw new Error(`Missing backend metadata for ${write.domain}/${write.entryId}.`);
          await this.db.metadata.put({ ...current, feedVersion: result.appliedFeedVersion });
          await this.db.pendingBackendFeedWrites.delete(sequence);
        }
      },
    );
    for (const { write, reason } of failures) {
      this.messages.showError(
        this.transloco.translate('BOOK_DETAIL.FEED_SYNC_FAILED', {
          domain: write.domain,
          id: write.entryId,
          reason,
        }),
      );
    }
  }

  private async acquireLease(): Promise<boolean> {
    return this.db.transaction('rw', this.db.metadata, async () => {
      const key = 'backend-feed-sync-lease';
      const lease = await this.db.metadata.get(key);
      if (lease?.leaseOwner !== this.owner && (lease?.leaseExpiresAt ?? 0) > Date.now())
        return false;
      await this.db.metadata.put({
        key,
        leaseOwner: this.owner,
        leaseExpiresAt: Date.now() + 60_000,
      });
      return true;
    });
  }

  private async releaseLease(): Promise<void> {
    const key = 'backend-feed-sync-lease';
    await this.db.transaction('rw', this.db.metadata, async () => {
      if ((await this.db.metadata.get(key))?.leaseOwner === this.owner)
        await this.db.metadata.delete(key);
    });
  }
}
