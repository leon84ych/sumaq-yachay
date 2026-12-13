import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { liveQuery } from 'dexie';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalDBService } from '../../../shared/local-db/local-db.service';
import { BackgroundRetrievalService } from '../../services/sync/background-retrieval.service';
import { ConfigService } from '../../services/config/config.service';

@Component({
  selector: 'app-sync',
  standalone: true,
  imports: [TranslocoPipe],
  templateUrl: './sync.component.html',
  styleUrl: './sync.component.css',
})
export class SyncComponent {
  private readonly database = inject(LocalDBService).indexedDB;
  private readonly config = inject(ConfigService);

  private readonly unsyncedCountSignal = toSignal<number>(
    liveQuery<number>(async () => {
      if (this.config.isLocalSampleDataEnabled()) return 0;
      const counts = await Promise.all(
        this.database.tables.map((table) =>
          table
            .toCollection()
            .filter((record) => {
              const status = (record as { syncStatus?: string }).syncStatus;
              return status === 'pending' || status === 'error';
            })
            .count(),
        ),
      );
      return counts.reduce((total, count) => total + count, 0);
    }),
  );
  readonly unsyncedCount = computed(() => this.unsyncedCountSignal() ?? 0);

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
}
