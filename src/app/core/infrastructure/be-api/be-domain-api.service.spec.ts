import 'fake-indexeddb/auto';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IndexedDB, LocalDBService } from '../../../shared/local-db/local-db.service';
import { BeDomainApiService } from './be-domain-api.service';
import { backendDomainVersionKey, getBackendVersion } from './be-domain-version';
import { DOMAIN_API } from '../persistence-api.port';
import { ConceptRepository } from '../../../features/domain/concepts/services/concepts-repository';
import { ConfigService } from '../../services/config/config.service';

describe('BeDomainApiService', () => {
  let db: IndexedDB;
  let service: BeDomainApiService;
  let http: HttpTestingController;
  const entry = {
    id: 'entry-1',
    bookId: 'book-1',
    domainType: 'CONCEPTS',
    itemRow: 2,
    term: 'Recall',
    definition: 'Remember',
    tags: ['learning'],
    specificData: { category: 'Study' },
    feedState: { recalled: 2, interval: 4, lastSeen: '2027-01-01T10:00:00Z' },
    contentVersion: 3,
    feedVersion: 5,
    createdAt: '2027-01-01T09:00:00Z',
    contentUpdatedAt: '2027-01-01T09:30:00Z',
  };

  beforeEach(async () => {
    db = new IndexedDB(`domain-api-${crypto.randomUUID()}`);
    await db.books.put({
      id: 'book-1',
      row: 7,
      name: 'Book',
      author: 'Writer',
      isbn: '',
      language: '',
      studying: true,
      page: 0,
      pages: 0,
      count: 0,
      updatedAt: '',
      thema: { version: '1.7', mainSubject: '', additionalSubjects: [], qualifiers: [] },
    });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LocalDBService, useValue: { indexedDB: db } },
        { provide: DOMAIN_API, useExisting: BeDomainApiService },
        { provide: ConfigService, useValue: { isLocalSampleDataEnabled: () => false } },
      ],
    });
    service = TestBed.inject(BeDomainApiService);
    http = TestBed.inject(HttpTestingController);
    document.cookie = 'XSRF-TOKEN=csrf-token';
  });

  afterEach(async () => {
    http.verify();
    document.cookie = 'XSRF-TOKEN=; Max-Age=0';
    await db.delete();
  });

  it('downloads pages without server search and stages versions with the mapped row', async () => {
    const result = service.getDomainPaginated(7, 'CONCEPTS', 1, 50);
    let request!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      request = http.expectOne((req) => req.url.endsWith('/catalog/book-1/domain-entries'));
    });
    expect(request.request.params.keys().sort()).toEqual(['domainType', 'page', 'pageSize']);
    expect(request.request.params.get('pageSize')).toBe('50');
    expect(request.request.withCredentials).toBe(true);
    request.flush({
      status: 'success',
      data: {
        items: [entry],
        currentPage: 1,
        totalItems: 1,
        totalPages: 1,
      },
    });
    const row = (await result).data.rows[0];
    expect(row).toMatchObject({
      bookId: 'book-1',
      bookRow: 7,
      book: 'Book',
      author: 'Writer',
      term: 'Recall',
      category: 'Study',
      tags: 'learning',
      recalled: 2,
    });
    expect(getBackendVersion(row)).toMatchObject({ contentVersion: 3, feedVersion: 5 });
    expect(row).not.toHaveProperty('contentVersion');
    expect(row).not.toHaveProperty('domainType');
    expect(
      await db.metadata.get(backendDomainVersionKey('book-1', 'CONCEPTS', 'entry-1')),
    ).toBeUndefined();
  });

  it('writes domain-specific data separately and uses content versions for updates', async () => {
    const create = service.addDomainItem(7, 'book-1', 'CONCEPTS', {
      id: 'entry-1',
      term: 'Recall',
      definition: 'Remember',
      category: 'Study',
      page: '2',
      tags: 'learning|study',
      book: 'Book',
      syncStatus: 'pending',
      recalled: 8,
    });
    const post = http.expectOne('http://localhost:8080/api/v1/catalog/book-1/domain-entries');
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    expect(post.request.body).toEqual({
      id: 'entry-1',
      domainType: 'CONCEPTS',
      fields: {
        term: 'Recall',
        definition: 'Remember',
        page: '2',
        tags: ['learning', 'study'],
        specificData: { category: 'Study' },
      },
    });
    post.flush({ status: 'success', data: entry });
    await expect(create).resolves.toBe('entry-1');

    const update = service.updateDomainItem(7, 'book-1', 'CONCEPTS', {
      id: 'entry-1',
      term: 'Changed',
      tags: '',
      category: 'Study',
    });
    let patch!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      patch = http.expectOne(
        'http://localhost:8080/api/v1/catalog/book-1/domain-entries/CONCEPTS/entry-1',
      );
    });
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.headers.get('If-Match')).toBe('"3"');
    expect(patch.request.body.fields).toEqual({
      term: 'Changed',
      tags: [],
      specificData: { category: 'Study' },
    });
    patch.flush({ status: 'success', data: { ...entry, term: 'Changed', contentVersion: 4 } });
    await update;
    expect(
      (await db.metadata.get(backendDomainVersionKey('book-1', 'CONCEPTS', 'entry-1')))
        ?.contentVersion,
    ).toBe(4);
  });

  it('refuses versioned writes when the local version is missing', async () => {
    await expect(service.deleteDomainItem(7, 'book-1', 'CONCEPTS', 'entry-1', 0)).rejects.toThrow(
      'Missing backend content version',
    );
    http.expectNone((req) => req.url.includes('/domain-entries/'));
  });

  it('converts Sheets-specific list and question option formats to native backend JSON', async () => {
    const eventCreate = service.addDomainItem(7, 'book-1', 'BOOK_EVENTS', {
      id: 'event-1',
      secondaryCharacterIds: 'char-1|char-2',
      followsEventIds: 'event-0',
      event: 'Happened',
      tags: '',
    });
    const eventRequest = http.expectOne('http://localhost:8080/api/v1/catalog/book-1/domain-entries');
    expect(eventRequest.request.body.fields.specificData).toEqual({
      secondaryCharacterIds: ['char-1', 'char-2'],
      followsEventIds: ['event-0'],
      event: 'Happened',
    });
    eventRequest.flush({
      status: 'success',
      data: { ...entry, id: 'event-1', domainType: 'BOOK_EVENTS' },
    });
    await eventCreate;

    const questionCreate = service.addDomainItem(7, 'book-1', 'QUESTIONS', {
      id: 'question-1',
      type: 'multiple-choice',
      options: '[{"id":"a","text":"Answer","isCorrect":true}]',
      aiGenerated: false,
      tags: '',
    });
    const questionRequest = http.expectOne('http://localhost:8080/api/v1/catalog/book-1/domain-entries');
    expect(questionRequest.request.body.fields).toMatchObject({
      type: 'multiple-choice',
      specificData: { options: [{ id: 'a', text: 'Answer', isCorrect: true }], aiGenerated: false },
    });
    questionRequest.flush({
      status: 'success',
      data: { ...entry, id: 'question-1', domainType: 'QUESTIONS' },
    });
    await questionCreate;
  });

  it('stores the downloaded version atomically and does not replace an in-flight local edit', async () => {
    const repository = TestBed.inject(ConceptRepository);
    const first = repository.getDomain(7);
    let request!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      request = http.expectOne((req) => req.url.endsWith('/catalog/book-1/domain-entries'));
    });
    request.flush({
      status: 'success',
      data: {
        items: [entry],
        currentPage: 1,
        totalItems: 1,
        totalPages: 1,
      },
    });
    await first;
    const key = backendDomainVersionKey('book-1', 'CONCEPTS', 'entry-1');
    expect((await db.metadata.get(key))?.contentVersion).toBe(3);

    const refresh = repository.getDomain(7);
    await vi.waitFor(() => {
      request = http.expectOne((req) => req.url.endsWith('/catalog/book-1/domain-entries'));
    });
    await db.concepts.update(['book-1', 'entry-1'], { term: 'Local edit', syncStatus: 'pending' });
    request.flush({
      status: 'success',
      data: {
        items: [{ ...entry, term: 'Remote edit', contentVersion: 4 }],
        currentPage: 1,
        totalItems: 1,
        totalPages: 1,
      },
    });
    await refresh;
    expect((await db.concepts.get(['book-1', 'entry-1']))?.term).toBe('Local edit');
    expect((await db.metadata.get(key))?.contentVersion).toBe(3);
  });

  it('downloads all entries in 50-item pages into IndexedDB', async () => {
    const repository = TestBed.inject(ConceptRepository);
    const download = repository.getDomain(7);
    let request!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      request = http.expectOne((req) => req.params.get('page') === '1');
    });
    expect(request.request.params.get('pageSize')).toBe('50');
    request.flush({ status: 'success', data: {
      items: Array.from({ length: 50 }, (_, index) => ({ ...entry, id: `entry-${index}` })),
      currentPage: 1, totalItems: 51, totalPages: 2,
    } });
    await vi.waitFor(() => {
      request = http.expectOne((req) => req.params.get('page') === '2');
    });
    request.flush({ status: 'success', data: {
      items: [{ ...entry, id: 'entry-50' }],
      currentPage: 2, totalItems: 51, totalPages: 2,
    } });
    await download;
    expect(await db.concepts.where('bookId').equals('book-1').count()).toBe(51);
    http.expectNone((req) => req.params.has('search') || req.params.get('page') === '3');
  });
});
