import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfigService } from '../../../core/services/config/config.service';
import { QuestionOption } from '../../domain/questions/model/questions-model';
import {
  QUIZ_HISTORY_PREVIEW_LENGTH,
  QuestionAttemptService,
} from '../../domain/questions/services/question-attempt.service';
import {
  QuestionPracticeFilters,
  QuestionPracticeItem,
  QuestionPracticeService,
} from '../../domain/questions/services/question-practice.service';
import { DomainEntryFooterComponent } from '../../domain/shared/domain-entry-footer/domain-entry-footer.component';

@Component({
  selector: 'app-question-quiz',
  imports: [CommonModule, TranslocoPipe, DomainEntryFooterComponent],
  templateUrl: './question-quiz.component.html',
  styleUrl: './question-quiz.component.css',
})
export class QuestionQuizComponent {
  private readonly practiceService = inject(QuestionPracticeService);
  private readonly configService = inject(ConfigService);
  private readonly attemptService = inject(QuestionAttemptService);
  private readonly destroyRef = inject(DestroyRef);
  readonly searchQuery = input('');
  readonly questions = signal<QuestionPracticeItem[]>([]);
  readonly currentIndex = signal(0);
  readonly selectedOptionId = signal('');
  readonly freeResponse = signal('');
  readonly answerRevealed = signal(false);
  readonly isSubmitted = signal(false);
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly learningDisabledBooks = signal<string[]>([]);
  readonly answerCorrect = signal<boolean | null>(null);
  private searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private requestVersion = 0;
  private sessionIds = new Map<string, string>();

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

  private scheduleSearch(query: string): void {
    ++this.requestVersion;
    if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer);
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
      const filters: QuestionPracticeFilters = { query: this.searchQuery().trim() };
      const questions = await this.practiceService.loadRandomBatch(filters);
      if (requestVersion !== this.requestVersion) return;
      this.questions.set(questions);
      this.learningDisabledBooks.set(
        await this.practiceService.disabledBookNamesForQuery(filters.query ?? ''),
      );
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
    await this.saveAttempt(
      isCorrect ? 'self-assessed: correct' : 'self-assessed: review',
      isCorrect,
    );
  }

  async submitChoice(): Promise<void> {
    const option = this.currentOptions().find(
      (candidate) => candidate.id === this.selectedOptionId(),
    );
    if (option) await this.saveAttempt(option.text, option.isCorrect);
  }

  async submitOpenResponse(): Promise<void> {
    const response = this.freeResponse().trim();
    if (response) await this.saveAttempt(response, null);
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

  private resetAnswerState(): void {
    this.selectedOptionId.set('');
    this.freeResponse.set('');
    this.answerRevealed.set(false);
    this.isSubmitted.set(false);
    this.answerCorrect.set(null);
  }
}
