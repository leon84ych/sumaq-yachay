import { inject, Injectable } from '@angular/core';
import {
  Domain,
  DomainRaw,
  domainTimestampsFromRaw,
  domainTimestampsToRaw,
  feedStateToRaw,
} from '../../../features/domain/shared/model/domain-shared-model';
import { LocalDBService } from '../../../shared/local-db/local-db.service';
import { DomainRepositoryInterface } from '../domain-repository-intreface';
import { DomainApiPort, PERSISTENCE_PAGE_SIZE } from '../persistence-api.port';
import { PaginatedPersistenceResponse } from '../persistence-models';
import { PersistenceMapper } from '../persistence-mapper';

@Injectable({ providedIn: 'root' })
export abstract class DriveDomainRepository<
  TRecord extends Domain,
  TRaw extends Omit<DomainRaw, 'tags'> & { tags?: string },
  TRowValues,
> implements DomainRepositoryInterface<TRaw, TRecord> {
  abstract api: DomainApiPort<TRaw>;
  abstract domain: string;
  abstract mapper: PersistenceMapper<TRecord, TRaw, TRowValues>;
  private readonly books = inject(LocalDBService).indexedDB.books;

  async getDomain(
    row: number,
    total: number | null = null,
    onPage?: (retrieved: number) => void,
  ): Promise<TRaw[]> {
    const records: TRaw[] = [];
    const totalPages = total ? Math.ceil(total / PERSISTENCE_PAGE_SIZE) : Infinity;
    for (let page = 1; page <= totalPages; page++) {
      const response = await this.getDomainPaginated(row, page, PERSISTENCE_PAGE_SIZE);
      records.push(...response.rows);
      if (response.rows.length > 0) onPage?.(response.rows.length);
      if (response.rows.length === 0 || page >= response.totalPages) break;
    }
    return records;
  }

  async getDomainPaginated(
    row: number,
    page: number,
    pageSize: number | null,
  ): Promise<PaginatedPersistenceResponse<TRaw>> {
    const response = await this.api.getDomainPaginated(row, this.domain, page, pageSize);
    if (!response.data || !Array.isArray(response.data.rows)) {
      throw new Error(
        `Malformed paginated response for ${this.domain} page ${page}: expected a rows array.`,
      );
    }
    return response.data;
  }

  async addDomainItem(record: TRecord, signal?: AbortSignal): Promise<TRecord> {
    const owner = await this.books.get(record.bookId);
    const context = { book: owner?.name ?? '', author: owner?.author ?? '' };
    const now = new Date();
    const rowData = this.payload({
      ...this.mapper.toRaw(record),
      ...context,
      ...domainTimestampsToRaw({ created: record.created ?? now, updated: now }),
      ...feedStateToRaw(record),
      syncStatus: 'synced',
    });
    const createdRowId = await this.api.addDomainItem(
      record.bookRow,
      record.bookId,
      this.domain,
      rowData,
      ...(signal ? [signal] : []),
    );
    const raw = { ...rowData, id: createdRowId, syncStatus: 'synced' } as TRaw;
    return { ...this.mapper.toRecord(raw), ...context, ...domainTimestampsFromRaw(raw) };
  }

  async updateDomainItem(record: TRecord, signal?: AbortSignal): Promise<TRecord> {
    const owner = await this.books.get(record.bookId);
    const context = { book: owner?.name ?? '', author: owner?.author ?? '' };
    const now = new Date();
    const rowData = this.payload({
      ...this.mapper.toRaw(record),
      ...context,
      ...domainTimestampsToRaw({ created: record.created ?? now, updated: now }),
      ...feedStateToRaw(record),
      syncStatus: 'synced',
    });
    await this.api.updateDomainItem(
      record.bookRow,
      record.bookId,
      this.domain,
      rowData,
      ...(signal ? [signal] : []),
    );
    const raw = { ...rowData, syncStatus: 'synced' } as TRaw;
    return { ...this.mapper.toRecord(raw), ...context, ...domainTimestampsFromRaw(raw) };
  }

  deleteDomainItem(record: TRecord, signal?: AbortSignal): Promise<void> {
    return this.api.deleteDomainItem(
      record.bookRow,
      record.bookId,
      this.domain,
      record.id,
      record.itemRow,
      ...(signal ? [signal] : []),
    );
  }

  private payload(value: object): Record<string, unknown> {
    return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined));
  }
}
