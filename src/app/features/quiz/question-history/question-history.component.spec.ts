// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import {
  QuestionAttemptService,
  QuestionBookHistory,
} from '../../domain/questions/services/question-attempt.service';
import { QuestionHistoryComponent } from './question-history.component';

describe('QuestionHistoryComponent', () => {
  it('loads history and filters it with the shared search query', async () => {
    const history = [
      createBookHistory('book-1', 'Los ríos profundos', 'José María Arguedas'),
      createBookHistory('book-2', 'Ficciones', 'Jorge Luis Borges'),
    ];
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        {
          provide: QuestionAttemptService,
          useValue: { history: vi.fn().mockResolvedValue(history) },
        },
      ],
    });
    const fixture = TestBed.createComponent(QuestionHistoryComponent);
    fixture.componentRef.setInput('searchQuery', 'Borges');
    await fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.componentInstance.filteredHistory().map((book) => book.bookId)).toEqual([
      'book-2',
    ]);
  });
});

function createBookHistory(
  bookId: string,
  bookName: string,
  bookAuthor: string,
): QuestionBookHistory {
  return { bookId, bookName, bookAuthor, latest: null, average: null, sessions: [] };
}
