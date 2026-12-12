import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfigService } from '../../../core/services/config/config.service';
import {
  QUIZ_HISTORY_PREVIEW_LENGTH,
  QuestionAttemptService,
  QuestionBookHistory,
} from '../../domain/questions/services/question-attempt.service';
import {
  QuestionPracticeFilters,
  QuestionPracticeItem,
  QuestionPracticeService,
} from '../../domain/questions/services/question-practice.service';
import { QuestionOption } from '../../domain/questions/model/questions-model';
import { StudySearchService } from '../../../core/services/search/study-search.service';
import { DomainEntryFooterComponent } from '../../domain/shared/domain-entry-footer/domain-entry-footer.component';

@Component({
  selector: 'app-question-practice',
  standalone: true,
  imports: [CommonModule, TranslocoPipe, DomainEntryFooterComponent],
  templateUrl: './question-practice.component.html',
  styleUrl: './question-practice.component.css',
})
export class QuestionPracticeComponent {
  private readonly practiceService = inject(QuestionPracticeService);
  private readonly configService = inject(ConfigService);
  private readonly attemptService = inject(QuestionAttemptService);
  private readonly destroyRef = inject(DestroyRef);

  readonly questions = signal<QuestionPracticeItem[]>([]);
  readonly searchQuery = inject(StudySearchService).query;
  readonly currentIndex = signal(0);
  readonly selectedOptionId = signal('');
  readonly freeResponse = signal('');
  readonly answerRevealed = signal(false);
  readonly isSubmitted = signal(false);
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly answerCorrect = signal<boolean | null>(null);
  private searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private requestVersion = 0;
  readonly activeTab = signal<'quiz' | 'history'>('quiz');
  readonly history = signal<QuestionBookHistory[]>([]);
  readonly expandedBookId = signal<string | null>(null);
  private sessionIds = new Map<string, string>();

  readonly filteredHistory = computed(() => {
    const query = this.searchQuery().trim().toLocaleLowerCase();
    if (!query) return this.history();
    return this.history().filter((book) => {
      const searchable = [
        book.bookName,
        book.bookAuthor,
        ...book.sessions.flatMap((session) =>
          session.items.flatMap((item) => [item.preview, item.sourceDomain, item.sourceTerm ?? '']),
        ),
      ]
        .join(' ')
        .toLocaleLowerCase();
      return searchable.includes(query);
    });
  });
  readonly currentQuestion = computed(() => this.questions()[this.currentIndex()] ?? null);
  readonly currentOptions = computed(() => {
    const question = this.currentQuestion();
    return question ? this.practiceService.optionsFor(question) : [];
  });
  readonly progressLabel = computed(() =>
    this.questions().length === 0 ? '' : `${this.currentIndex() + 1}/${this.questions().length}`,
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      ++this.requestVersion;
      if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer);
    });
    effect(() => {
      const query = this.searchQuery();
      this.configService.localSampleDataEnabled();
      untracked(() => this.scheduleSearch(query));
    });
  }

  onSearchInput(query: string): void {
    this.searchQuery.set(query);
  }

  private scheduleSearch(query: string): void {
    ++this.requestVersion;
    if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer);
    if (this.activeTab() === 'history') return;
    this.questions.set([]);
    this.currentIndex.set(0);
    this.resetAnswerState();
    this.errorMessage.set(null);
    this.isLoading.set(true);
    this.searchDebounceTimer = setTimeout(() => {
      this.searchDebounceTimer = null;
      if (query === this.searchQuery()) void this.refreshSample();
    }, 250);
  }

  async refreshSample(): Promise<void> {
    const requestVersion = ++this.requestVersion;
    this.isLoading.set(true);
    this.errorMessage.set(null);
    try {
      const filters: QuestionPracticeFilters = {
        query: this.searchQuery().trim(),
      };
      const questions = await this.practiceService.loadRandomBatch(filters);
      if (requestVersion !== this.requestVersion) return;
      this.questions.set(questions);
      this.sessionIds = await this.attemptService.startBatch(questions);
      this.currentIndex.set(0);
      this.resetAnswerState();
    } catch (error) {
      if (requestVersion === this.requestVersion) {
        this.errorMessage.set(
          error instanceof Error ? error.message : 'DOMAINS.QUESTIONS.PRACTICE.ERROR',
        );
      }
    } finally {
      if (requestVersion === this.requestVersion) this.isLoading.set(false);
    }
  }

  selectOption(option: QuestionOption): void {
    if (!this.answerRevealed()) this.selectedOptionId.set(option.id);
  }

  revealFlashcardAnswer(): void {
    this.answerRevealed.set(true);
  }

  async assessFlashcard(isCorrect: boolean): Promise<void> {
    const response = isCorrect ? 'self-assessed: correct' : 'self-assessed: review';
    await this.saveAttempt(response, isCorrect);
  }

  async submitChoice(): Promise<void> {
    const option = this.currentOptions().find(
      (candidate) => candidate.id === this.selectedOptionId(),
    );
    if (!option) return;
    await this.saveAttempt(option.text, option.isCorrect);
  }

  async submitOpenResponse(): Promise<void> {
    const response = this.freeResponse().trim();
    if (!response) return;
    await this.saveAttempt(response, null);
  }

  async advance(): Promise<void> {
    if (this.currentIndex() + 1 < this.questions().length) {
      this.currentIndex.update((index) => index + 1);
      this.resetAnswerState();
      return;
    }
    await this.refreshSample();
  }

  private async saveAttempt(userResponse: string, isCorrect: boolean | null): Promise<void> {
    const question = this.currentQuestion();
    if (!question || this.isSaving() || this.isSubmitted()) return;

    this.isSaving.set(true);
    this.errorMessage.set(null);
    try {
      await this.attemptService.record({
        questionId: question.id,
        sessionId: this.sessionIds.get(question.id),
        bookId: question.bookId,
        bookRow: question.bookRow,
        timestamp: new Date().toISOString(),
        userResponse,
        isCorrect,
        type: question.type,
        questionPreview: question.question
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, QUIZ_HISTORY_PREVIEW_LENGTH),
        sourceDomain: question.sourceDomain,
        sourceTerm: question.sourceTerm,
      });
      this.answerCorrect.set(isCorrect);
      this.answerRevealed.set(true);
      this.isSubmitted.set(true);
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'DOMAINS.QUESTIONS.PRACTICE.SAVE_ERROR',
      );
    } finally {
      this.isSaving.set(false);
    }
  }

  async selectTab(tab: 'quiz' | 'history'): Promise<void> {
    this.activeTab.set(tab);
    if (tab === 'history') {
      this.history.set(await this.attemptService.history());
    } else if (this.searchQuery().trim()) {
      await this.refreshSample();
    }
  }

  toggleBook(bookId: string): void {
    this.expandedBookId.update((current) => (current === bookId ? null : bookId));
  }

  private resetAnswerState(): void {
    this.selectedOptionId.set('');
    this.freeResponse.set('');
    this.answerRevealed.set(false);
    this.isSubmitted.set(false);
    this.answerCorrect.set(null);
  }
}
