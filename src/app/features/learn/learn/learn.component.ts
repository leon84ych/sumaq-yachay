import { NgComponentOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  Type,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfigService } from '../../../core/services/config/config.service';
import { StudySearchService } from '../../../core/services/search/study-search.service';
import { IndexSelectListComponent } from '../../domain/index/components/index-select-list/index-select-list.component';
import { ChapterFilterService } from '../../domain/index/services/chapter-filter.service';
import { PlaceEntryCardComponent } from '../../domain/places/components/place-entry-card/place-entry-card.component';
import { GlossaryEntryCardComponent } from '../../domain/glossary/components/glossary-entry-card/glossary-entry-card.component';
import { NotesEntryCardComponent } from '../../domain/notes/components/notes-entry-card/notes-entry-card.component';
import { PassageEntryCardComponent } from '../../domain/passages/components/passage-entry-card/passage-entry-card.component';
import { QuoteEntryCardComponent } from '../../domain/quotes/components/quote-entry-card/quote-entry-card.component';
import { CharacterEntryCardComponent } from '../../domain/characters/components/character-entry-card/character-entry-card.component';
import { ConceptEntryCardComponent } from '../../domain/concepts/components/concept-entry-card/concept-entry-card.component';
import { LearnFeedEntryCardComponent } from '../components/learn-feed-entry-card/learn-feed-entry-card.component';
import { LearnFeedEntry, LearnFeedService } from '../services/learn-feed.service';

const BATCH_SIZE = 20;

@Component({
  selector: 'app-learn',
  imports: [TranslocoPipe, NgComponentOutlet, IndexSelectListComponent],
  templateUrl: './learn.component.html',
  styleUrls: ['./learn.component.css'],
})
export class Learn {
  private readonly destroyRef = inject(DestroyRef);
  private readonly learnFeedService = inject(LearnFeedService);
  private readonly configService = inject(ConfigService);
  readonly chapterFilter = inject(ChapterFilterService);
  private readonly seenEntryIds = new Set<string>();
  private requestedChapterId = '';
  private readonly loadMoreTrigger = viewChild<ElementRef<HTMLElement>>('loadMoreTrigger');
  private intersectionObserver: IntersectionObserver | null = null;
  private observedLoadTrigger: HTMLElement | null = null;

  readonly helpOpen = signal(false);
  readonly helpSections = ['SEARCH', 'INDEX', 'SELECTION', 'REVIEW'];
  readonly entries = signal<LearnFeedEntry[]>([]);
  readonly searchQuery = inject(StudySearchService).query;
  readonly isLoading = signal(false);
  readonly hasMore = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly learningDisabledBooks = signal<string[]>([]);
  /** Holds the book only when it is the single one matching the search. */
  readonly singleBookIds = signal<string[]>([]);
  private searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private requestVersion = 0;

  componentFor(entry: LearnFeedEntry): Type<unknown> {
    switch (entry.domain) {
      case 'CHARACTER':
        return CharacterEntryCardComponent;
      case 'CONCEPTS':
        return ConceptEntryCardComponent;
      case 'GLOSARY':
        return GlossaryEntryCardComponent;
      case 'NOTES':
        return NotesEntryCardComponent;
      case 'PASSAGES':
        return PassageEntryCardComponent;
      case 'PLACES':
        return PlaceEntryCardComponent;
      case 'QUOTES':
        return QuoteEntryCardComponent;
      default:
        return LearnFeedEntryCardComponent;
    }
  }

  componentInputs(entry: LearnFeedEntry): Record<string, unknown> {
    const context = {
      bookName: entry.bookName,
      bookAuthor: entry.bookAuthor,
    };

    switch (entry.domain) {
      case 'CHARACTER':
        return {
          ...context,
          row: entry.sourceRow,
          showActions: false,
          showFeedReview: true,
        };
      case 'CONCEPTS':
        return {
          ...context,
          row: entry.sourceRow,
          sourceDomain: entry.domain,
          showActions: false,
          showFeedReview: true,
          showContext: true,
        };
      case 'GLOSARY':
      case 'NOTES':
        return {
          ...context,
          row: entry.sourceRow,
          showActions: false,
          showFeedReview: true,
        };
      case 'PASSAGES':
        return {
          ...context,
          row: entry.sourceRow,
          showActions: false,
          showFeedReview: true,
          showReadAction: true,
          showContext: true,
          readerMode: 'internal',
        };
      case 'PLACES':
        return {
          ...context,
          row: entry.sourceRow,
          showActions: false,
          showFeedReview: true,
          showContext: true,
        };
      case 'QUOTES':
        return {
          ...context,
          row: entry.sourceRow,
          showActions: false,
          showFeedReview: true,
        };
      default:
        return { entry };
    }
  }

  constructor() {
    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            void this.loadMore();
          }
        },
        { rootMargin: '0px 0px 300px 0px' },
      );
      effect(() => this.observeLoadMoreTrigger());
    }

    this.destroyRef.onDestroy(() => {
      ++this.requestVersion;
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
      }
      this.intersectionObserver?.disconnect();
    });
    effect(() => {
      const query = this.searchQuery();
      this.configService.localSampleDataEnabled();
      untracked(() => this.scheduleSearch(query));
    });
    effect(() => {
      const chapterId = this.chapterFilter.chapter()?.record.id ?? '';
      untracked(() => {
        if (chapterId !== this.requestedChapterId) {
          this.scheduleSearch(this.searchQuery());
        }
      });
    });
  }

  onSearchInput(query: string): void {
    this.searchQuery.set(query);
  }

  private observeLoadMoreTrigger(): void {
    const observer = this.intersectionObserver;
    if (!observer) {
      return;
    }

    if (this.observedLoadTrigger) {
      observer.unobserve(this.observedLoadTrigger);
    }

    const trigger = this.loadMoreTrigger()?.nativeElement ?? null;
    this.observedLoadTrigger =
      trigger && this.hasMore() && !this.isLoading() && !this.errorMessage() ? trigger : null;

    if (this.observedLoadTrigger) {
      observer.observe(this.observedLoadTrigger);
    }
  }

  private scheduleSearch(query: string): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }

    const requestVersion = ++this.requestVersion;
    this.requestedChapterId = this.chapterFilter.chapter()?.record.id ?? '';
    this.seenEntryIds.clear();
    this.entries.set([]);
    this.hasMore.set(true);
    this.errorMessage.set(null);
    this.isLoading.set(true);

    this.searchDebounceTimer = setTimeout(() => {
      this.searchDebounceTimer = null;
      void this.loadBatch(requestVersion, query.trim());
    }, 250);
  }

  async loadMore(): Promise<void> {
    if (this.isLoading() || !this.hasMore()) {
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    await this.loadBatch(this.requestVersion, this.searchQuery().trim());
  }

  private async loadBatch(requestVersion: number, query: string): Promise<void> {
    try {
      const chapter = this.chapterFilter.chapter();
      const matchedBookIds = new Set<string>();
      const batch = await this.learnFeedService.loadRandomBatch(
        this.seenEntryIds,
        BATCH_SIZE,
        query,
        { chapter, matchedBookIds },
      );
      this.learningDisabledBooks.set(await this.learnFeedService.disabledBookNamesForQuery(query));
      if (requestVersion !== this.requestVersion) {
        return;
      }
      const singleBookIds = matchedBookIds.size === 1 ? [...matchedBookIds] : [];
      this.singleBookIds.set(singleBookIds);
      // Another book's chapter was ignored, so dropping it must not reload the feed.
      if (chapter && !singleBookIds.includes(chapter.record.bookId)) {
        this.requestedChapterId = '';
      }
      // Scheduling bookkeeping must not hide entries that were already loaded.
      await this.learnFeedService
        .markAsShown(batch)
        .catch((error) => console.warn('Could not record shown feed entries:', error));
      if (requestVersion !== this.requestVersion) {
        return;
      }
      for (const entry of batch) {
        this.seenEntryIds.add(entry.id);
      }
      this.entries.update((current) => [...current, ...batch]);
      this.hasMore.set(batch.length === BATCH_SIZE);
    } catch (error) {
      console.error('Could not load the study feed:', error);
      if (requestVersion === this.requestVersion) {
        this.errorMessage.set('LEARN.ERROR');
      }
    } finally {
      if (requestVersion === this.requestVersion) {
        this.isLoading.set(false);
      }
    }
  }
}
