// @vitest-environment jsdom

import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { LocalDBService, IndexedDB } from '../../../shared/local-db/local-db.service';
import { SyncComponent } from './sync.component';
import { BackgroundRetrievalService } from '../../services/sync/background-retrieval.service';
import { ConfigService } from '../../services/config/config.service';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { USE_BACKEND_DOMAIN_API } from '../../infrastructure/be-api/be-domain-mode';

describe('SyncComponent', () => {
  const databaseName = 'sync-component-spec';
  let database: IndexedDB;
  let sampleMode: ReturnType<typeof signal<boolean>>;

  beforeEach(async () => {
    await Dexie.delete(databaseName);
    database = new IndexedDB(databaseName);
    sampleMode = signal(false);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [
        SyncComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              NAV: {
                SYNC: {
                  PENDING: '{{count}} pending changes',
                  UP_TO_DATE: 'All changes synced',
                  RECHECK: 'Recheck pending items. Current count: {{count}}',
                  RECHECKING: 'Rechecking pending items',
                  RECHECK_BUTTON: 'Recheck',
                  ITEMS_TITLE: 'Items not synchronized',
                  NO_ITEMS: 'No pending or failed items.',
                  MORE_ITEMS: '{{count}} additional items are not shown.',
                  STATUS: { PENDING: 'Pending', ERROR: 'Error' },
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: LocalDBService, useValue: { indexedDB: database } },
        {
          provide: ConfigService,
          useValue: { isLocalSampleDataEnabled: () => sampleMode() },
        },
      ],
    }).compileComponents();
  });

  it('shows a green indicator when there are no unsynced records', async () => {
    const fixture = TestBed.createComponent(SyncComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.unsyncedCount()).toBe(0);
    expect(fixture.nativeElement.querySelector('.sync-indicator--pending')).toBeNull();
    expect(fixture.nativeElement.querySelector('.sync-indicator__ball').textContent.trim()).toBe(
      '✓',
    );
  });

  it('reports a blocked backend feed update even when the content is synced', async () => {
    TestBed.overrideProvider(USE_BACKEND_DOMAIN_API, { useValue: true });
    await database.pendingBackendFeedWrites.bulkAdd([
      { mutationId: 'one', bookId: 'book-1', domain: 'CONCEPTS', entryId: 'entry-1',
        ownerEmail: 'owner@example.com', feedState: {}, blocked: 'conflict' },
      { mutationId: 'two', bookId: 'book-1', domain: 'CONCEPTS', entryId: 'entry-1',
        ownerEmail: 'owner@example.com', feedState: {} },
    ]);
    const fixture = TestBed.createComponent(SyncComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.unsyncedCount()).toBe(1));
    expect(fixture.componentInstance.unsyncedItems()).toEqual([
      expect.objectContaining({ id: 'entry-1', domain: 'CONCEPTS', status: 'error' }),
    ]);
  });

  it('counts pending and failed records across tables and updates after sync', async () => {
    await database.quotes.bulkPut([
      {
        id: 'pending',
        bookId: 'book-1',
        bookRow: 1,
        itemRow: 1,
        quote: 'q',
        analysis: '',
        book: '',
        author: '',
        page: '',
        tags: [],
        contributor: '',
        syncStatus: 'pending',
      },
      {
        id: 'failed',
        bookId: 'book-1',
        bookRow: 1,
        itemRow: 2,
        quote: 'q',
        analysis: '',
        book: '',
        author: '',
        page: '',
        tags: [],
        contributor: '',
        syncStatus: 'error',
      },
      {
        id: 'synced',
        bookId: 'book-1',
        bookRow: 1,
        itemRow: 3,
        quote: 'q',
        analysis: '',
        book: '',
        author: '',
        page: '',
        tags: [],
        contributor: '',
        syncStatus: 'synced',
      },
    ]);
    const fixture = TestBed.createComponent(SyncComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.unsyncedCount()).toBe(2));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.sync-indicator--pending')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.sync-indicator__ball').textContent.trim()).toBe(
      '2',
    );

    await database.quotes.update(['book-1', 'pending'], { syncStatus: 'synced' });
    await vi.waitFor(() => expect(fixture.componentInstance.unsyncedCount()).toBe(1));
  });

  it('shows a yellow indicator with the remaining count while retrieving in background', async () => {
    const fixture = TestBed.createComponent(SyncComponent);
    const operation = TestBed.inject(BackgroundRetrievalService).begin(10);
    fixture.detectChanges();

    const indicator = fixture.nativeElement.querySelector('.sync-indicator');
    expect(indicator.classList).toContain('sync-indicator--retrieving');
    expect(fixture.nativeElement.querySelector('.sync-indicator__ball').textContent.trim()).toBe(
      '10',
    );

    operation.progress(4);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.sync-indicator__ball').textContent.trim()).toBe(
      '6',
    );

    operation.end();
    fixture.detectChanges();
    expect(indicator.classList).not.toContain('sync-indicator--retrieving');
  });

  it('rechecks the local count without processing pending writes', async () => {
    const fixture = TestBed.createComponent(SyncComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await database.quotes.put({
      id: 'pending',
      bookId: 'book-1',
      bookRow: 1,
      itemRow: 1,
      quote: 'q',
      analysis: '',
      book: '',
      author: '',
      page: '',
      tags: [],
      contributor: '',
      syncStatus: 'error',
    });

    await fixture.componentInstance.recheck();
    fixture.detectChanges();

    expect(fixture.componentInstance.unsyncedCount()).toBe(1);
    expect(fixture.nativeElement.querySelector('.sync-indicator__ball').textContent.trim()).toBe(
      '1',
    );
    expect(await database.pendingDomainWrites.count()).toBe(0);
    expect(await database.quotes.get(['book-1', 'pending'])).toMatchObject({
      syncStatus: 'error',
    });
  });

  it('shows at most five unsynced items and links to their domain entries', async () => {
    await database.quotes.bulkPut(
      Array.from({ length: 6 }, (_, index) => ({
        id: `pending-${index}`,
        bookId: 'book-1',
        bookRow: 1,
        itemRow: index + 1,
        quote: `Pending quote ${index + 1}`,
        analysis: '',
        book: '',
        author: '',
        page: '',
        tags: [],
        contributor: '',
        syncStatus: 'pending' as const,
      })),
    );
    const fixture = TestBed.createComponent(SyncComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.unsyncedCount()).toBe(6));
    await fixture.componentInstance.toggleList();
    fixture.detectChanges();

    const links = fixture.nativeElement.querySelectorAll('.sync-items li a');
    expect(links).toHaveLength(5);
    expect(links[0].getAttribute('href')).toContain('/catalog/book-1');
    expect(fixture.nativeElement.querySelector('.sync-items').textContent).toContain(
      '1 additional items are not shown.',
    );
  });

  it('does not report pending records while Local Sample Data mode is active', async () => {
    await database.quotes.put({
      id: 'sample',
      bookId: 'book-1',
      bookRow: 1,
      itemRow: 1,
      quote: 'q',
      analysis: '',
      book: '',
      author: '',
      page: '',
      tags: [],
      contributor: '',
      syncStatus: 'pending',
    });
    sampleMode.set(true);
    const fixture = TestBed.createComponent(SyncComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.unsyncedCount()).toBe(0));
  });
});
