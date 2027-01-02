import { Injectable, Injector, inject } from '@angular/core';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { LOCAL_SAMPLE_DOMAIN_TABLES } from '../../../../core/services/storage/local-sample-data';
import { ConfigService } from '../../../../core/services/config/config.service';
import { DomainName } from '../../../catalog/book-detail/models/domain-sheet-config';
import { normalizeFeedInterval } from '../model/feed-interval';
import { AllDomainWriteSyncService } from '../domain-repository/all-domain-write-sync.service';
import { Domain } from '../model/domain-shared-model';
import { isFeedDomain } from '../../../catalog/book-detail/models/domain-sheet-config';
import { PassageWriteSyncService } from '../domain-repository/domain-write-sync.service';
import { PassageRecord } from '../../passages/model/passages-model';
import { BeFeedSyncService } from '../../../../core/infrastructure/be-api/be-feed-sync.service';
import { USE_BACKEND_DOMAIN_API } from '../../../../core/infrastructure/be-api/be-domain-mode';

export type DomainEntryReviewDomain = Exclude<DomainName, 'INDEX' | 'QUESTIONS'>;
export type DomainEntryReviewOutcome = 'forgotten' | 'recalled';

export interface DomainEntryReviewData {
  domain: DomainEntryReviewDomain;
  record: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class DomainEntryReviewService {
  private readonly localDBService = inject(LocalDBService);
  private readonly configService = inject(ConfigService);
  private readonly sync = inject(AllDomainWriteSyncService);
  private readonly injector = inject(Injector);
  private readonly usesBackend = inject(USE_BACKEND_DOMAIN_API);

  async incrementReviewCount(
    entry: DomainEntryReviewData,
    outcome: DomainEntryReviewOutcome,
  ): Promise<number> {
    const bookId = entry.record['bookId'];
    const recordId = entry.record['id'];
    if (typeof bookId !== 'string' || typeof recordId !== 'string') {
      throw new Error(`Cannot update ${outcome} count: feed record keys are missing.`);
    }

    const tableName = LOCAL_SAMPLE_DOMAIN_TABLES[entry.domain];
    if (!tableName) {
      throw new Error(`Cannot update ${outcome} count for domain ${entry.domain}.`);
    }

    const storedCount = entry.record[outcome];
    const currentCount =
      typeof storedCount === 'number' && Number.isFinite(storedCount) ? storedCount : 0;
    const nextCount = currentCount + 1;
    const maximumInterval = this.configService.getFeedMaxIntervalDays();
    const currentInterval = normalizeFeedInterval(entry.record['interval'], maximumInterval);
    const nextInterval =
      outcome === 'forgotten'
        ? Math.max(1, currentInterval / 2)
        : Math.min(maximumInterval, currentInterval * 2);
    const lastReview = new Date();
    const changes = { [outcome]: nextCount, interval: nextInterval, lastReview };
    if (this.usesBackend && !this.configService.isLocalSampleDataEnabled()) {
      await this.injector.get(BeFeedSyncService).update(entry.domain, tableName, bookId, recordId, changes);
    } else if (isFeedDomain(entry.domain)) {
      const updated = await this.localDBService.indexedDB
        .table(tableName)
        .update([bookId, recordId], changes);
      if (!updated) {
        throw new Error(`Could not update ${outcome} count for feed record ${recordId}.`);
      }
      if (!this.configService.isLocalSampleDataEnabled()) {
        const record = { ...entry.record, ...changes };
        const queued =
          entry.domain === 'PASSAGES'
            ? this.injector.get(PassageWriteSyncService).save(record as unknown as PassageRecord, true)
            : this.sync.save(entry.domain, record as unknown as Domain, true);
        void queued.catch((error) =>
          console.warn(`Could not queue review sync for ${entry.domain}/${recordId}:`, error),
        );
      }
    } else {
      const updated = await this.localDBService.indexedDB
        .table(tableName)
        .update([bookId, recordId], changes);
      if (!updated) {
        throw new Error(`Could not update ${outcome} count for feed record ${recordId}.`);
      }
    }

    entry.record[outcome] = nextCount;
    entry.record['interval'] = nextInterval;
    entry.record['lastReview'] = lastReview;
    return nextCount;
  }
}
