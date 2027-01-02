import 'fake-indexeddb/auto';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleAuthService } from '../../../features/authentication/services/google-auth-service';
import { ConfigService } from '../../services/config/config.service';
import { GlobalMessageService } from '../../services/global-message.service';
import { IndexedDB, LocalDBService } from '../../../shared/local-db/local-db.service';
import { backendDomainVersionKey } from './be-domain-version';
import { BeFeedSyncService } from './be-feed-sync.service';

describe('BeFeedSyncService', () => {
  let db: IndexedDB;
  let service: BeFeedSyncService;
  let http: HttpTestingController;
  let showError: ReturnType<typeof vi.fn>;
  const key = backendDomainVersionKey('book-1', 'CONCEPTS', 'entry-1');

  beforeEach(async () => {
    db = new IndexedDB(`feed-sync-${crypto.randomUUID()}`);
    await db.concepts.put({
      id: 'entry-1',
      bookId: 'book-1',
      bookRow: 7,
      itemRow: 2,
      term: 'Recall',
      definition: 'Remember',
      category: '',
      tags: [],
      contributor: '',
      syncStatus: 'synced',
      recalled: 1,
      interval: 2,
    });
    await db.metadata.put({ key, contentVersion: 3, feedVersion: 5 });
    const user = signal({ email: 'owner@example.com' });
    const sample = signal(false);
    showError = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LocalDBService, useValue: { indexedDB: db } },
        { provide: GoogleAuthService, useValue: { currentUser: user } },
        {
          provide: ConfigService,
          useValue: {
            localSampleDataEnabled: sample,
            isLocalSampleDataEnabled: () => sample(),
          },
        },
        { provide: GlobalMessageService, useValue: { showError } },
        { provide: TranslocoService, useValue: { translate: (value: string) => value } },
      ],
    });
    service = TestBed.inject(BeFeedSyncService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(async () => {
    TestBed.resetTestingModule();
    http.verify();
    await db.delete();
  });

  it('persists and synchronizes a feed snapshot without changing content', async () => {
    await service.update('CONCEPTS', 'concepts', 'book-1', 'entry-1', {
      recalled: 2,
      interval: 4,
      lastReview: new Date('2027-01-01T10:00:00Z'),
    });
    expect(await db.pendingBackendFeedWrites.count()).toBe(1);
    let request!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      request = http.expectOne(
        'http://localhost:8080/api/v1/catalog/book-1/domain-entries/feed-state:sync',
      );
    });
    const item = request.request.body.items[0];
    expect(item).toMatchObject({
      id: 'entry-1',
      domainType: 'CONCEPTS',
      expectedFeedVersion: 5,
      feedState: { recalled: 2, interval: 4, lastReview: '2027-01-01T10:00:00.000Z' },
    });
    request.flush({
      status: 'success',
      data: {
        items: [
          {
            mutationId: item.mutationId,
            status: 'applied',
            appliedFeedVersion: 6,
          },
        ],
      },
    });
    await vi.waitFor(async () => expect(await db.pendingBackendFeedWrites.count()).toBe(0));
    expect(await db.metadata.get(key)).toMatchObject({ contentVersion: 3, feedVersion: 6 });
    expect(await db.concepts.get(['book-1', 'entry-1'])).toMatchObject({
      term: 'Recall',
      recalled: 2,
    });
  });

  it('retains a conflicting update and reports the failure', async () => {
    await service.update('CONCEPTS', 'concepts', 'book-1', 'entry-1', { recalled: 2 });
    let request!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      request = http.expectOne(
        'http://localhost:8080/api/v1/catalog/book-1/domain-entries/feed-state:sync',
      );
    });
    request.flush({
      status: 'success',
      data: {
        items: [
          {
            mutationId: request.request.body.items[0].mutationId,
            status: 'conflict',
          },
        ],
      },
    });
    await vi.waitFor(async () => {
      const writes = await db.pendingBackendFeedWrites.toArray();
      expect(writes[0]?.blocked).toBe('conflict');
    });
    expect(showError).toHaveBeenCalled();
    expect((await db.concepts.get(['book-1', 'entry-1']))?.recalled).toBe(2);
    expect((await db.metadata.get(key))?.feedVersion).toBe(5);
  });

  it('batches at most 50 distinct entries and retains failures in order', async () => {
    const entries = Array.from({ length: 51 }, (_, index) => ({
      mutationId: `mutation-${index + 1}`,
      bookId: 'book-1',
      domain: 'CONCEPTS',
      entryId: `entry-${index + 1}`,
      ownerEmail: 'owner@example.com',
      feedState: { recalled: 2 },
    }));
    await db.metadata.bulkPut(
      entries.map(({ entryId }) => ({
        key: backendDomainVersionKey('book-1', 'CONCEPTS', entryId),
        contentVersion: 3,
        feedVersion: 5,
      })),
    );
    await db.pendingBackendFeedWrites.bulkAdd(entries);
    await service.update('CONCEPTS', 'concepts', 'book-1', 'entry-1', { recalled: 3 });

    let first!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      first = http.expectOne(
        'http://localhost:8080/api/v1/catalog/book-1/domain-entries/feed-state:sync',
      );
    });
    const firstItems: { mutationId: string; id: string; expectedFeedVersion: number }[] =
      first.request.body.items;
    expect(firstItems).toHaveLength(50);
    expect(new Set(firstItems.map((item) => item.id)).size).toBe(50);
    expect(firstItems.every((item) => item.expectedFeedVersion === 5)).toBe(true);
    first.flush({
      status: 'success',
      data: {
        items: firstItems
          .map((item, index) =>
            index === 0
              ? { mutationId: item.mutationId, status: 'forbidden' }
              : { mutationId: item.mutationId, status: 'applied', appliedFeedVersion: 6 },
          )
          .reverse(),
      },
    });
    let second!: ReturnType<HttpTestingController['expectOne']>;
    await vi.waitFor(() => {
      second = http.expectOne(
        'http://localhost:8080/api/v1/catalog/book-1/domain-entries/feed-state:sync',
      );
    });
    expect(second.request.body.items).toHaveLength(1);
    expect(second.request.body.items[0].id).toBe('entry-51');
    second.flush({
      status: 'success',
      data: {
        items: [{ mutationId: 'mutation-51', status: 'alreadyApplied', appliedFeedVersion: 6 }],
      },
    });
    await vi.waitFor(async () => expect(await db.pendingBackendFeedWrites.count()).toBe(2));
    const remaining = await db.pendingBackendFeedWrites.orderBy('sequence').toArray();
    expect(remaining[0]).toMatchObject({ mutationId: 'mutation-1', blocked: 'forbidden' });
    expect(remaining[1]).toMatchObject({ entryId: 'entry-1' });
    expect((await db.metadata.get(key))?.feedVersion).toBe(5);
    expect(
      (await db.metadata.get(backendDomainVersionKey('book-1', 'CONCEPTS', 'entry-51')))
        ?.feedVersion,
    ).toBe(6);
    expect(showError).toHaveBeenCalled();
  });
});
