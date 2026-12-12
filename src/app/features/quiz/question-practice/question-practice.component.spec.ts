// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../core/services/config/config.service';
import {
  QuestionAttemptService,
  QuestionBookHistory,
} from '../../domain/questions/services/question-attempt.service';
import {
  QuestionPracticeItem,
  QuestionPracticeService,
} from '../../domain/questions/services/question-practice.service';
import { QuestionPracticeComponent } from './question-practice.component';

describe('QuestionPracticeComponent', () => {
  let recordAttempt: ReturnType<typeof vi.fn>;
  let sampleMode: ReturnType<typeof signal<boolean>>;
  let loadRandomBatch: ReturnType<typeof vi.fn>;
  let startBatch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    recordAttempt = vi.fn().mockResolvedValue(1);
    sampleMode = signal(false);
    loadRandomBatch = vi.fn().mockResolvedValue([]);
    startBatch = vi.fn().mockResolvedValue(new Map());
    TestBed.configureTestingModule({
      providers: [
        {
          provide: QuestionPracticeService,
          useValue: {
            loadBooks: vi.fn().mockResolvedValue([]),
            loadAvailableTags: vi.fn().mockResolvedValue([]),
            loadRandomBatch,
            optionsFor: (question: QuestionPracticeItem) => question.options,
          },
        },
        {
          provide: QuestionAttemptService,
          useValue: {
            record: recordAttempt,
            startBatch,
            history: vi.fn().mockResolvedValue([]),
          },
        },
        { provide: ConfigService, useValue: { localSampleDataEnabled: sampleMode } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  function createComponent(question: QuestionPracticeItem): QuestionPracticeComponent {
    const component = TestBed.runInInjectionContext(() => new QuestionPracticeComponent());
    component.questions.set([question]);
    return component;
  }

  it('reloads questions when sample mode is enabled without navigating away', async () => {
    vi.useFakeTimers();
    const sampleQuestion = createQuestion('flashcard');
    loadRandomBatch.mockImplementation(async () => (sampleMode() ? [sampleQuestion] : []));
    const component = TestBed.runInInjectionContext(() => new QuestionPracticeComponent());
    TestBed.flushEffects();
    await vi.advanceTimersByTimeAsync(250);
    expect(component.questions()).toEqual([]);

    sampleMode.set(true);
    TestBed.flushEffects();
    await vi.advanceTimersByTimeAsync(250);

    expect(component.questions()).toEqual([sampleQuestion]);
  });

  it('records a flashcard self-assessment after its answer is revealed', async () => {
    const question = createQuestion('flashcard');
    const component = createComponent(question);

    component.revealFlashcardAnswer();
    await component.assessFlashcard(true);

    expect(recordAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        questionId: question.id,
        bookId: question.bookId,
        bookRow: question.bookRow,
        userResponse: 'self-assessed: correct',
        isCorrect: true,
        type: 'flashcard',
      }),
    );
  });

  it('records multiple-choice correctness from the configured option', async () => {
    const question = createQuestion('multiple-choice');
    const component = createComponent(question);
    component.selectOption(question.options[0]);

    await component.submitChoice();

    expect(recordAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ userResponse: 'Right choice', isCorrect: true }),
    );
  });

  it('records open responses without automatic grading', async () => {
    const question = createQuestion('open');
    const component = createComponent(question);
    component.freeResponse.set('  My own response  ');

    await component.submitOpenResponse();

    expect(recordAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ userResponse: 'My own response', isCorrect: null }),
    );
  });

  it('filters history using the shared search query', () => {
    const component = TestBed.runInInjectionContext(() => new QuestionPracticeComponent());
    component.history.set([
      createBookHistory('book-1', 'Los ríos profundos', 'José María Arguedas'),
      createBookHistory('book-2', 'Ficciones', 'Jorge Luis Borges'),
    ]);

    component.searchQuery.set('borges');

    expect(component.filteredHistory().map((book) => book.bookId)).toEqual(['book-2']);
  });
});

function createBookHistory(
  bookId: string,
  bookName: string,
  bookAuthor: string,
): QuestionBookHistory {
  return {
    bookId,
    bookName,
    bookAuthor,
    latest: null,
    average: null,
    sessions: [],
  };
}

function createQuestion(type: QuestionPracticeItem['type']): QuestionPracticeItem {
  return {
    id: 'question-1',
    bookId: 'book-1',
    bookRow: 7,
    itemRow: 2,
    aiGenerated: false,
    question: 'Prompt',
    answer: 'Reference answer',
    type,
    sourceDomain: 'CONCEPTS',
    contributor: 'author',
    syncStatus: 'synced',
    tags: [],
    options: [
      { id: 'right', text: 'Right choice', isCorrect: true },
      { id: 'wrong', text: 'Wrong choice', isCorrect: false },
    ],
    bookName: 'Book',
    bookAuthor: 'Author',
  };
}
