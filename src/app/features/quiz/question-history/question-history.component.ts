import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  QuestionAttemptService,
  QuestionBookHistory,
} from '../../domain/questions/services/question-attempt.service';

@Component({
  selector: 'app-question-history',
  imports: [CommonModule, TranslocoPipe],
  templateUrl: './question-history.component.html',
  styleUrl: './question-history.component.css',
})
export class QuestionHistoryComponent {
  private readonly attemptService = inject(QuestionAttemptService);
  readonly searchQuery = input('');
  readonly history = signal<QuestionBookHistory[]>([]);
  readonly expandedBookId = signal<string | null>(null);
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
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

  constructor() {
    effect(() => {
      void this.load();
    });
  }

  async load(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    try {
      this.history.set(await this.attemptService.history());
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'DOMAINS.QUESTIONS.PRACTICE.ERROR',
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  toggleBook(bookId: string): void {
    this.expandedBookId.update((current) => (current === bookId ? null : bookId));
  }
}
