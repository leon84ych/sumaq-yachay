import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, fromEvent, takeUntil } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { DomainName } from '../../../features/catalog/book-detail/models/domain-sheet-config';
import { LocalDBService } from '../../../shared/local-db/local-db.service';
import { parseIdList } from '../persistence-mappers';
import {
  ApiResponse,
  CreateDomainApiResponse,
  DomainApiPort,
  PaginatedApiResponse,
  PERSISTENCE_PAGE_SIZE,
  SheetNamesApiResponse,
} from '../persistence-api.port';
import { BeCsrfService } from './be-csrf.service';
import { attachBackendVersion, backendDomainVersionKey } from './be-domain-version';

interface BackendResponse<T> {
  status: string;
  data: T;
}

interface BackendDomainEntry extends Record<string, unknown> {
  id: string;
  bookId: string;
  domainType: DomainName;
  itemRow: number;
  specificData?: Record<string, unknown> | null;
  feedState?: Record<string, unknown> | null;
  contentVersion: number;
  feedVersion: number;
}

interface BackendDomainPage {
  items: BackendDomainEntry[];
  currentPage: number;
  totalItems: number;
  totalPages: number;
}

const COMMON_FIELDS = ['page', 'tags', 'contributor'] as const;
const DOMAIN_FIELDS: Record<DomainName, { shared: string[]; specific: string[] }> = {
  INDEX: { shared: ['name'], specific: ['parentId'] },
  CONCEPTS: { shared: ['term', 'definition'], specific: ['category'] },
  QUOTES: { shared: ['title'], specific: ['quote', 'analysis'] },
  PASSAGES: { shared: ['title'], specific: ['passageText'] },
  CHARACTER: { shared: ['name', 'description', 'color'], specific: ['roleType', 'role', 'nature'] },
  PLACES: { shared: ['name', 'type', 'description', 'color'], specific: ['nature', 'coordinates'] },
  BOOK_EVENTS: {
    shared: ['description', 'color'],
    specific: [
      'mainCharacterId',
      'secondaryCharacterIds',
      'placeId',
      'followsEventIds',
      'dateTimeStart',
      'dateTimeEnd',
      'dateLabel',
      'eventOrder',
      'event',
    ],
  },
  RELATIONS: {
    shared: ['relationType', 'directed', 'description', 'color'],
    specific: ['sourceCharacterId', 'targetCharacterId'],
  },
  ASSOCIATIONS: {
    shared: ['relationType', 'directed', 'description', 'color'],
    specific: ['sourceConceptId', 'targetConceptId'],
  },
  GLOSARY: {
    shared: ['term', 'definition'],
    specific: ['language', 'partOfSpeech', 'etymology', 'synonyms', 'antonyms', 'contextSentence'],
  },
  NOTES: { shared: ['title', 'type', 'color'], specific: ['text'] },
  QUESTIONS: {
    shared: ['type'],
    specific: [
      'question',
      'answer',
      'options',
      'sourceDomain',
      'sourceRowId',
      'sourceTerm',
      'difficulty',
      'aiGenerated',
    ],
  },
};

@Injectable({ providedIn: 'root' })
export class BeDomainApiService implements DomainApiPort<Record<string, unknown>> {
  private readonly http = inject(HttpClient);
  private readonly csrf = inject(BeCsrfService);
  private readonly db = inject(LocalDBService).indexedDB;
  private readonly baseUrl = environment.backendApiUrl.replace(/\/+$/, '');

  async getDomainPaginated(
    bookRow: number,
    domain: string,
    page: number,
    pageSize: number | null,
  ): Promise<ApiResponse<PaginatedApiResponse<Record<string, unknown>>>> {
    const book = await this.db.books.where('row').equals(bookRow).first();
    if (!book) throw new Error(`Catalog row ${bookRow} was not found locally.`);
    const type = this.domainType(domain);
    const size = pageSize ?? PERSISTENCE_PAGE_SIZE;
    const response = await firstValueFrom(
      this.http.get<BackendResponse<BackendDomainPage>>(this.collectionUrl(book.id), {
        withCredentials: true,
        params: { page, pageSize: size, domainType: type },
      }),
    );
    const data = this.unwrap(response);
    if (
      !Array.isArray(data.items) ||
      !Number.isInteger(data.currentPage) ||
      data.currentPage !== page ||
      !Number.isInteger(data.totalItems) ||
      data.totalItems < 0 ||
      !Number.isInteger(data.totalPages) ||
      data.totalPages < 0
    )
      throw new Error('Invalid backend domain pagination response.');
    const rows: Record<string, unknown>[] = [];
    for (const entry of data.items) {
      this.validateEntry(entry, book.id, type);
      rows.push(
        attachBackendVersion(this.toRaw(entry, bookRow, book.name, book.author), {
          bookId: entry.bookId,
          domain: entry.domainType,
          id: entry.id,
          contentVersion: entry.contentVersion,
          feedVersion: entry.feedVersion,
        }),
      );
    }
    return this.success({
      sheetName: type,
      page,
      pageSize: size,
      totalRows: data.totalItems,
      totalPages: data.totalPages,
      rows,
    });
  }

  async addDomainItem(
    _row: number,
    bookId: string,
    domain: string,
    rowData: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<string> {
    const type = this.domainType(domain);
    const id = this.id(rowData);
    const request = this.http.post<BackendResponse<BackendDomainEntry>>(
      this.collectionUrl(bookId),
      { id, domainType: type, fields: this.toFields(type, rowData) },
      { withCredentials: true, headers: this.csrf.headers() },
    );
    const entry = this.unwrap(
      await firstValueFrom(signal ? request.pipe(takeUntil(fromEvent(signal, 'abort'))) : request),
    );
    this.validateEntry(entry, bookId, type, id);
    await this.rememberVersions(entry);
    return entry.id;
  }

  async updateDomainItem(
    _row: number,
    bookId: string,
    domain: string,
    rowData: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<void> {
    const type = this.domainType(domain);
    const id = this.id(rowData);
    const request = this.http.patch<BackendResponse<BackendDomainEntry>>(
      this.entryUrl(bookId, type, id),
      { fields: this.toFields(type, rowData) },
      { withCredentials: true, headers: await this.versionHeaders(bookId, type, id) },
    );
    const entry = this.unwrap(
      await firstValueFrom(signal ? request.pipe(takeUntil(fromEvent(signal, 'abort'))) : request),
    );
    this.validateEntry(entry, bookId, type, id);
    await this.rememberVersions(entry);
  }

  async deleteDomainItem(
    _row: number,
    bookId: string,
    domain: string,
    id: string,
    _itemRow: number,
    signal?: AbortSignal,
  ): Promise<void> {
    const type = this.domainType(domain);
    const request = this.http.delete(this.entryUrl(bookId, type, id), {
      withCredentials: true,
      headers: await this.versionHeaders(bookId, type, id),
    });
    await firstValueFrom(signal ? request.pipe(takeUntil(fromEvent(signal, 'abort'))) : request);
    await this.db.transaction(
      'rw',
      [this.db.metadata, this.db.pendingBackendFeedWrites],
      async () => {
        await this.db.metadata.delete(backendDomainVersionKey(bookId, type, id));
        await this.db.pendingBackendFeedWrites
          .where('[bookId+domain+entryId]')
          .equals([bookId, type, id])
          .delete();
      },
    );
  }

  getSheetNames(_row: number): Promise<ApiResponse<SheetNamesApiResponse>> {
    throw new Error('Backend domains do not have sheets.');
  }

  createDomain(
    _row: number,
    _domain: string,
    _headers: string[],
  ): Promise<ApiResponse<CreateDomainApiResponse>> {
    throw new Error('Backend domains are created by adding an entry.');
  }

  deleteDomain(_row: number, _domain: string): Promise<ApiResponse<Record<string, unknown>>> {
    throw new Error('Backend domains cannot be deleted as a group.');
  }

  private toFields(domain: DomainName, raw: Record<string, unknown>): Record<string, unknown> {
    const definition = DOMAIN_FIELDS[domain];
    const fields: Record<string, unknown> = {};
    for (const key of [...COMMON_FIELDS, ...definition.shared]) {
      if (raw[key] !== undefined) fields[key] = raw[key];
    }
    fields['tags'] = parseIdList(raw['tags']);
    const specific: Record<string, unknown> = {};
    for (const key of definition.specific) {
      const value = raw[key];
      if (value === undefined) continue;
      if (key === 'secondaryCharacterIds' || key === 'followsEventIds') {
        specific[key] = parseIdList(value);
      } else if (key === 'options' && typeof value === 'string') {
        specific[key] = JSON.parse(value);
      } else {
        specific[key] = value;
      }
    }
    fields['specificData'] = specific;
    return fields;
  }

  private toRaw(
    entry: BackendDomainEntry,
    bookRow: number,
    book: string,
    author: string,
  ): Record<string, unknown> {
    const raw: Record<string, unknown> = {
      id: entry.id,
      bookId: entry.bookId,
      itemRow: entry.itemRow,
      bookRow,
      book,
      author,
      tags: Array.isArray(entry['tags']) ? entry['tags'].join('|') : '',
      created: entry['createdAt'],
      updated: entry['contentUpdatedAt'],
      syncStatus: 'synced',
    };
    for (const key of [
      ...COMMON_FIELDS.filter((field) => field !== 'tags'),
      ...DOMAIN_FIELDS[entry.domainType].shared,
    ]) {
      if (entry[key] != null) raw[key] = entry[key];
    }
    for (const key of DOMAIN_FIELDS[entry.domainType].specific) {
      if (entry.specificData?.[key] != null) raw[key] = entry.specificData[key];
    }
    for (const key of [
      'affinity',
      'forgotten',
      'recalled',
      'interval',
      'easeFactor',
      'complexity',
      'lastSeen',
      'lastReview',
    ]) {
      if (entry.feedState?.[key] != null) raw[key] = entry.feedState[key];
    }
    return raw;
  }

  private async rememberVersions(entry: BackendDomainEntry): Promise<void> {
    const key = backendDomainVersionKey(entry.bookId, entry.domainType, entry.id);
    await this.db.transaction(
      'rw',
      [this.db.metadata, this.db.pendingDomainWrites, this.db.pendingBackendFeedWrites],
      async () => {
        const previous = await this.db.metadata.get(key);
        const feedPending = await this.db.pendingBackendFeedWrites
          .where('[bookId+domain+entryId]')
          .equals([entry.bookId, entry.domainType, entry.id])
          .count();
        await this.db.metadata.put({
          key,
          contentVersion: entry.contentVersion,
          feedVersion:
            feedPending && previous?.feedVersion !== undefined
              ? previous.feedVersion
              : entry.feedVersion,
        });
      },
    );
  }

  private async versionHeaders(
    bookId: string,
    domain: DomainName,
    id: string,
  ): Promise<HttpHeaders> {
    const version = (await this.db.metadata.get(backendDomainVersionKey(bookId, domain, id)))
      ?.contentVersion;
    if (!Number.isSafeInteger(version) || version! < 0) {
      throw new Error(
        `Missing backend content version for ${domain}/${id}; download the entry before updating it.`,
      );
    }
    return this.csrf.headers().set('If-Match', `"${version}"`);
  }

  private validateEntry(
    entry: BackendDomainEntry,
    bookId: string,
    domain: DomainName,
    id?: string,
  ): void {
    if (
      !entry ||
      !entry.id ||
      entry.bookId !== bookId ||
      entry.domainType !== domain ||
      (id !== undefined && entry.id !== id) ||
      !Number.isSafeInteger(entry.itemRow) ||
      entry.itemRow < 0 ||
      (entry['tags'] != null &&
        (!Array.isArray(entry['tags']) ||
          !entry['tags'].every((tag) => typeof tag === 'string'))) ||
      (entry.specificData != null &&
        (typeof entry.specificData !== 'object' || Array.isArray(entry.specificData))) ||
      (entry.feedState != null &&
        (typeof entry.feedState !== 'object' || Array.isArray(entry.feedState))) ||
      !Number.isSafeInteger(entry.contentVersion) ||
      entry.contentVersion < 0 ||
      !Number.isSafeInteger(entry.feedVersion) ||
      entry.feedVersion < 0
    )
      throw new Error(`Invalid backend ${domain} entry response.`);
  }

  private domainType(domain: string): DomainName {
    if (!Object.hasOwn(DOMAIN_FIELDS, domain))
      throw new Error(`Unsupported backend domain: ${domain}`);
    return domain as DomainName;
  }

  private id(row: Record<string, unknown>): string {
    if (typeof row['id'] !== 'string' || !row['id'])
      throw new Error('A domain entry id is required.');
    return row['id'];
  }

  private collectionUrl(bookId: string): string {
    return `${this.baseUrl}/api/v1/catalog/${encodeURIComponent(bookId)}/domain-entries`;
  }

  private entryUrl(bookId: string, domain: DomainName, id: string): string {
    return `${this.collectionUrl(bookId)}/${encodeURIComponent(domain)}/${encodeURIComponent(id)}`;
  }

  private unwrap<T>(response: BackendResponse<T>): T {
    if (!response || response.status !== 'success' || response.data == null) {
      throw new Error('Invalid backend domain response.');
    }
    return response.data;
  }

  private success<T>(data: T): ApiResponse<T> {
    return { status: 'success', message: '', email: '', role: 'user', data };
  }
}
