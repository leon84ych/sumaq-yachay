import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StudySearchService } from '../../../core/services/search/study-search.service';
import { ConfigService } from '../../../core/services/config/config.service';
import { Learn } from './learn.component';
import { LearnFeedEntry, LearnFeedService } from '../services/learn-feed.service';
import { Chapter } from '../../domain/index/model/chapter-pages';
import { NotesEntryCardComponent } from '../../domain/notes/components/notes-entry-card/notes-entry-card.component';

class MockIntersectionObserver implements IntersectionObserver {
  static latest: MockIntersectionObserver | undefined;

  readonly root = null;
  readonly rootMargin = '0px';
  readonly scrollMargin = '0px';
  readonly thresholds: number[] = [];
  readonly observe = vi.fn();
  readonly unobserve = vi.fn();
  readonly disconnect = vi.fn();

  constructor(private readonly callback: IntersectionObserverCallback) {
    MockIntersectionObserver.latest = this;
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  trigger(): void {
    this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this);
  }
}

describe('Learn', () => {
  const loadRandomBatch = vi.fn();
  const markAsShown = vi.fn();
  const canFetchRemote = vi.fn();
  let sampleMode: ReturnType<typeof signal<boolean>>;

  beforeEach(() => {
    MockIntersectionObserver.latest = undefined;
    loadRandomBatch.mockReset().mockResolvedValue([]);
    markAsShown.mockReset().mockResolvedValue(undefined);
    canFetchRemote.mockReset().mockReturnValue(false);
    sampleMode = signal(false);
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    TestBed.configureTestingModule({
      imports: [Learn],
      providers: [
        {
          provide: LearnFeedService,
          useValue: {
            loadRandomBatch,
            markAsShown,
            canFetchRemote,
            disabledBookNamesForQuery: vi.fn().mockResolvedValue([]),
          },
        },
        { provide: StudySearchService, useValue: { query: signal('') } },
        { provide: ConfigService, useValue: { localSampleDataEnabled: sampleMode } },
      ],
    });
    TestBed.overrideComponent(Learn, {
      set: { template: '<div #loadMoreTrigger></div>', imports: [] },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  it('reloads the feed when sample mode is enabled without navigating away', async () => {
    vi.useFakeTimers();
    const sampleEntry = { id: 'sample-1' };
    loadRandomBatch.mockImplementation(async () => (sampleMode() ? [sampleEntry] : []));
    const fixture = TestBed.createComponent(Learn);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(250);
    expect(fixture.componentInstance.entries()).toEqual([]);

    sampleMode.set(true);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(250);

    expect(fixture.componentInstance.entries()).toEqual([sampleEntry]);
    fixture.destroy();
  });

  it('still shows loaded entries when recording them as shown fails', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    loadRandomBatch.mockResolvedValue([{ id: 'entry-1' }]);
    markAsShown.mockRejectedValue(new Error('update failed'));
    const fixture = TestBed.createComponent(Learn);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(250);

    expect(fixture.componentInstance.entries()).toEqual([{ id: 'entry-1' }]);
    expect(fixture.componentInstance.errorMessage()).toBeNull();
    fixture.destroy();
  });

  it('offers the chapter filter for a single matching book and reloads with the chapter', async () => {
    vi.useFakeTimers();
    let books = ['book-1'];
    loadRandomBatch.mockImplementation(async (_ids, _size, _query, filter) => {
      books.forEach((book) => filter.matchedBookIds.add(book));
      return [];
    });
    const fixture = TestBed.createComponent(Learn);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(250);
    const component = fixture.componentInstance;
    expect(component.singleBookIds()).toEqual(['book-1']);

    const chapter = { record: { id: 'one', bookId: 'book-1' } } as unknown as Chapter;
    component.chapterFilter.chapter.set(chapter);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(250);
    expect(loadRandomBatch).toHaveBeenCalledTimes(2);
    expect(loadRandomBatch.mock.lastCall?.[3].chapter).toBe(chapter);

    books = ['book-1', 'book-2'];
    component.onSearchInput('book');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(250);
    expect(component.singleBookIds()).toEqual([]);

    // Removing the select clears its chapter; the feed is already unfiltered.
    component.chapterFilter.chapter.set(null);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(250);
    expect(loadRandomBatch).toHaveBeenCalledTimes(3);
    fixture.destroy();
  });

  it('renders notes with the card that offers the reader', () => {
    const component = TestBed.createComponent(Learn).componentInstance;
    const entry = { domain: 'NOTES', sourceRow: { id: 'note-1' } } as unknown as LearnFeedEntry;

    expect(component.componentFor(entry)).toBe(NotesEntryCardComponent);
    expect(component.componentInputs(entry)).toMatchObject({
      row: entry.sourceRow,
      showActions: false,
      showFeedReview: true,
    });
  });

  it('loads the next batch when the feed sentinel enters the viewport', async () => {
    const fixture = TestBed.createComponent(Learn);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.isLoading.set(false);
    fixture.detectChanges();

    const observer = MockIntersectionObserver.latest;
    expect(observer).toBeDefined();
    expect(observer?.observe).toHaveBeenCalledWith(fixture.nativeElement.firstChild);

    const loadMore = vi.spyOn(component, 'loadMore');
    observer?.trigger();

    expect(loadMore).toHaveBeenCalledOnce();
    await loadMore.mock.results[0]?.value;
    fixture.destroy();
  });
});
