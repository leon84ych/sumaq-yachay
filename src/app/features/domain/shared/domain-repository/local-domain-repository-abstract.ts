import { inject } from '@angular/core';
import { Table } from 'dexie';
import { ConfigService } from '../../../../core/services/config/config.service';
import { DomainRepositoryInterface } from '../../../../core/infrastructure/domain-repository-intreface';
import { PaginatedPersistenceResponse } from '../../../../core/infrastructure/persistence-models';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { Domain } from '../model/domain-shared-model';
import { USE_BACKEND_DOMAIN_API } from '../../../../core/infrastructure/be-api/be-domain-mode';
import {
  backendDomainVersionKey,
  copyBackendVersion,
  getBackendVersion,
} from '../../../../core/infrastructure/be-api/be-domain-version';

interface DomainWriteGateway<TRecord> {
  addDomainItem(record: TRecord): Promise<TRecord>;
  updateDomainItem(record: TRecord): Promise<TRecord>;
  deleteDomainItem(record: TRecord): Promise<void>;
}

export abstract class LocalDomainRepositoryAbstract<
  TRecord extends Domain,
> implements DomainRepositoryInterface<TRecord> {
  protected readonly configService = inject(ConfigService);
  protected readonly localDBService = inject(LocalDBService);
  protected readonly usesBackendDomains = inject(USE_BACKEND_DOMAIN_API);

  protected abstract get localTable(): Table<TRecord, [string, string]>;
  protected abstract get writeGateway(): DomainWriteGateway<TRecord>;

  protected withRemoteVersion(record: TRecord, raw: object): TRecord {
    return copyBackendVersion(record, raw);
  }

  protected async commitBackendVersions(records: TRecord[]): Promise<void> {
    const database = this.localDBService.indexedDB;
    for (const record of records) {
      const version = getBackendVersion(record);
      if (!version) continue;
      const key = backendDomainVersionKey(version.bookId, version.domain, version.id);
      const pending = await database.pendingDomainWrites.get([version.domain, version.bookId, version.id]);
      if (pending) continue;
      const feedPending = await database.pendingBackendFeedWrites
        .where('[bookId+domain+entryId]').equals([version.bookId, version.domain, version.id]).count();
      const previous = await database.metadata.get(key);
      await database.metadata.put({
        key,
        contentVersion: version.contentVersion,
        feedVersion: feedPending && previous?.feedVersion !== undefined
          ? previous.feedVersion
          : version.feedVersion,
      });
    }
  }

  abstract getDomain(
    bookRow: number,
    total: number | null,
    onPage?: (retrieved: number) => void,
  ): Promise<TRecord[]>;

  /**
   * Replaces the book's local records with the server version, discarding unsynced local
   * changes and records missing on the server. Local study progress is preserved by the merge.
   */
  async overwriteFromServer(
    bookRow: number,
    total: number | null,
    onPage?: (retrieved: number) => void,
  ): Promise<TRecord[]> {
    const book = await this.localDBService.indexedDB.books.where('row').equals(bookRow).first();
    const unsynced = book
      ? await this.localTable
          .where('bookId')
          .equals(book.id)
          .filter((record) => record.syncStatus !== 'synced')
          .toArray()
      : [];
    // Unsynced records are protected by the regular merge, so release them before refreshing.
    if (unsynced.length > 0) {
      await this.localTable.bulkPut(
        unsynced.map((record) => ({ ...record, syncStatus: 'synced' })),
      );
    }

    let records: TRecord[];
    try {
      records = await this.getDomain(bookRow, total, onPage);
    } catch (error) {
      if (unsynced.length > 0) await this.localTable.bulkPut(unsynced);
      throw error;
    }

    const bookId = book?.id ?? records[0]?.bookId;
    if (bookId) {
      const serverIds = new Set(records.map((record) => record.id));
      await this.localTable
        .where('bookId')
        .equals(bookId)
        .filter((record) => !serverIds.has(record.id))
        .delete();
    }
    return records;
  }

  protected async snapshotForRefresh(bookRow: number) {
    const database = this.localDBService.indexedDB;
    const book = await database.books.where('row').equals(bookRow).first();
    const records = book ? await this.localTable.where('bookId').equals(book.id).toArray() : [];
    return {
      book,
      records: new Map(records.map((record) => [record.id, JSON.stringify(record)])),
    };
  }

  protected async mergeRemoteRecords(
    records: TRecord[],
    snapshot: Awaited<ReturnType<LocalDomainRepositoryAbstract<TRecord>['snapshotForRefresh']>>,
  ): Promise<TRecord[]> {
    const bookId = snapshot.book?.id ?? records[0]?.bookId;
    if (!bookId) return records;
    const database = this.localDBService.indexedDB;
    let merged: TRecord[] = [];
    const tables = this.usesBackendDomains
      ? [this.localTable, database.pendingBackendFeedWrites, database.pendingDomainWrites, database.metadata]
      : [this.localTable];
    await database.transaction('rw', tables, async () => {
      const local = await this.localTable.where('bookId').equals(bookId).toArray();
      const protectedRecords = local.filter(
        (record) =>
          record.syncStatus === 'pending' ||
          record.syncStatus === 'error' ||
          snapshot.records.get(record.id) !== JSON.stringify(record),
      );
      const protectedIds = new Set(protectedRecords.map((record) => record.id));
      const currentIds = new Set(local.map((record) => record.id));
      const deleted = new Set([...snapshot.records.keys()].filter((id) => !currentIds.has(id)));
      const remote = records.filter(
        (record) => !protectedIds.has(record.id) && !deleted.has(record.id),
      );
      await this.preserveLocalFeedState(remote);
      if (this.usesBackendDomains) {
        for (const record of remote) {
          const pendingFeed = await database.pendingBackendFeedWrites
            .where('[bookId+entryId]')
            .equals([record.bookId, record.id])
            .count();
          const stored = local.find((item) => item.id === record.id);
          if (pendingFeed && stored) {
            for (const key of ['affinity', 'forgotten', 'recalled', 'interval', 'easeFactor', 'complexity', 'lastSeen', 'lastReview']) {
              if (key in stored) Object.assign(record, { [key]: stored[key] });
              else delete record[key];
            }
          }
        }
      }
      await this.localTable.bulkPut(remote);
      if (this.usesBackendDomains) await this.commitBackendVersions(remote);
      merged = [...remote, ...protectedRecords];
    });
    return merged;
  }

  protected async preserveLocalFeedState(
    records: (TRecord & {
      lastSeen?: Date;
      lastReview?: Date;
      interval?: number;
      forgotten?: number;
      recalled?: number;
    })[],
  ): Promise<void> {
    const existingRecords = await this.localTable.bulkGet(
      records.map((record) => [record.bookId, record.id]),
    );
    records.forEach((record, index) => {
      const localRecord = existingRecords[index];
      for (const dateField of ['lastSeen', 'lastReview'] as const) {
        const value = localRecord?.[dateField];
        if (!(dateField in record) && value instanceof Date) {
          record[dateField] = value;
        }
      }
      for (const numericField of ['interval', 'forgotten', 'recalled'] as const) {
        const value = localRecord?.[numericField];
        if (!(numericField in record) && typeof value === 'number' && Number.isFinite(value)) {
          record[numericField] = value;
        }
      }
      for (const field of ['affinity', 'easeFactor', 'complexity', 'repetitions', 'history']) {
        if (!(field in record) && localRecord && field in localRecord) {
          Object.assign(record, { [field]: localRecord[field] });
        }
      }
    });
  }

  getDomainPaginated(
    _row: number,
    _page: number,
    _pageSize: number | null,
  ): Promise<PaginatedPersistenceResponse<TRecord>> {
    throw new Error('Method not implemented.');
  }

  async addDomainItem(record: TRecord): Promise<TRecord> {
    const table = this.localTable;
    const now = new Date();
    const sampleMode = this.configService.isLocalSampleDataEnabled();
    const pendingRecord: TRecord = {
      ...(await this.withBookContext(record)),
      created: now,
      updated: now,
      syncStatus: sampleMode ? 'synced' : 'pending',
    };

    if (sampleMode) {
      await table.put(pendingRecord);
      return pendingRecord;
    }

    await table.put(pendingRecord);

    try {
      const syncedRecord = await this.writeGateway.addDomainItem(pendingRecord);
      await this.localDBService.indexedDB.transaction('rw', table, async () => {
        if (syncedRecord.id !== pendingRecord.id) {
          await table.delete([pendingRecord.bookId, pendingRecord.id]);
        }
        await table.put(syncedRecord);
      });
      return syncedRecord;
    } catch (error) {
      await table.put({ ...pendingRecord, syncStatus: 'error' });
      throw error;
    }
  }

  async updateDomainItem(record: TRecord): Promise<TRecord> {
    const table = this.localTable;
    const existing = await table.get([record.bookId, record.id]);
    const sampleMode = this.configService.isLocalSampleDataEnabled();
    const pendingRecord: TRecord = {
      ...(await this.withBookContext(record)),
      created: existing?.created ?? record.created ?? new Date(),
      updated: new Date(),
      syncStatus: sampleMode ? 'synced' : 'pending',
    };

    if (sampleMode) {
      await table.put(pendingRecord);
      return pendingRecord;
    }

    await table.put(pendingRecord);

    try {
      const syncedRecord = await this.writeGateway.updateDomainItem(pendingRecord);
      await table.put(syncedRecord);
      return syncedRecord;
    } catch (error) {
      await table.put({ ...pendingRecord, syncStatus: 'error' });
      throw error;
    }
  }

  async deleteDomainItem(record: TRecord): Promise<void> {
    if (!this.configService.isLocalSampleDataEnabled()) {
      await this.writeGateway.deleteDomainItem(record);
    }
    await this.localTable.delete([record.bookId, record.id]);
  }

  private async withBookContext(record: TRecord): Promise<TRecord> {
    const book = await this.localDBService.indexedDB.books.get(record.bookId);
    return { ...record, book: book?.name ?? '', author: book?.author ?? '' };
  }
}
