import { DomainRepositoryInterface } from '../domain-repository-intreface';
import { inject, Injectable } from '@angular/core';
import { DomainApiPort, PERSISTENCE_PAGE_SIZE } from '../persistence-api.port';
import { GASPaginatedResponseRaw } from './gas-model.model';
import { GASMapperInterface } from './gas-mapper-interface';
import {
  Domain,
  DomainRaw,
  domainTimestampsFromRaw,
  domainTimestampsToRaw,
  feedStateToRaw,
} from '../../../features/domain/shared/model/domain-shared-model';
import { LocalDBService } from '../../../shared/local-db/local-db.service';

@Injectable({
  providedIn: 'root',
})
export abstract class GASDomainRepositoryAbstract<
  TRecord extends Domain,
  TRaw extends DomainRaw,
  TRowValues,
> implements DomainRepositoryInterface<TRaw, TRecord> {
  abstract api: DomainApiPort<TRaw>;
  abstract domain: string;
  abstract mapper: GASMapperInterface<TRecord, TRaw, TRowValues>;
  private readonly books = inject(LocalDBService).indexedDB.books;

  /**
   * Retrieves the domain items in a paginated manner until the total number of items is reached.
   * @param row The row number to start fetching from.
   * @param total The total number of items to retrieve (optional). If not provided, all items will be fetched.
   * @param onPage Optional callback invoked with the number of items received in each page.
   * @returns A promise that resolves to an array of domain items.
   */
  async getDomain(
    row: number,
    total: number | null = null,
    onPage?: (retrieved: number) => void,
  ): Promise<TRaw[]> {
    const domain: TRaw[] = [];
    const totalPages = total ? Math.ceil(total / PERSISTENCE_PAGE_SIZE) : Infinity;
    for (let page = 1; page <= totalPages; page++) {
      const response = await this.getDomainPaginated(row, page, PERSISTENCE_PAGE_SIZE);
      domain.push(...response.rows);
      if (response.rows.length > 0) onPage?.(response.rows.length);
      if (response.rows.length === 0) break;
    }
    return domain;
  }

  async getDomainPaginated(
    row: number,
    page: number,
    pageSize: number | null,
  ): Promise<GASPaginatedResponseRaw<TRaw>> {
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
    const created = record.created ?? now;
    const timestamps = { created, updated: now };
    const rowData = this.payload({
      ...this.mapper.toRaw(record),
      ...context,
      ...domainTimestampsToRaw(timestamps),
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
    const rawRecord = {
      ...rowData,
      id: createdRowId,
      syncStatus: 'synced',
    } as TRaw;

    return {
      ...this.mapper.toRecord(rawRecord),
      ...context,
      ...domainTimestampsFromRaw(rawRecord),
    };
  }

  async updateDomainItem(record: TRecord, signal?: AbortSignal): Promise<TRecord> {
    const owner = await this.books.get(record.bookId);
    const context = { book: owner?.name ?? '', author: owner?.author ?? '' };
    const now = new Date();
    const timestamps = { created: record.created ?? now, updated: now };
    const rowData = this.payload({
      ...this.mapper.toRaw(record),
      ...context,
      ...domainTimestampsToRaw(timestamps),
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
    const rawRecord = {
      ...rowData,
      syncStatus: 'synced',
    } as TRaw;
    return {
      ...this.mapper.toRecord(rawRecord),
      ...context,
      ...domainTimestampsFromRaw(rawRecord),
    };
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
