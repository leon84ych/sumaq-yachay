// @vitest-environment jsdom

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../core/services/config/config.service';
import { QuestionAttemptService } from '../../domain/questions/services/question-attempt.service';
import {
  QuestionPracticeItem,
  QuestionPracticeService,
} from '../../domain/questions/services/question-practice.service';
import { QuestionQuizComponent } from './question-quiz.component';

describe('QuestionQuizComponent', () => {
  let recordAttempt: ReturnType<typeof vi.fn>;
  let sampleMode: ReturnType<typeof signal<boolean>>;
  let loadRandomBatch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    recordAttempt = vi.fn().mockResolvedValue(1);
    sampleMode = signal(false);
    loadRandomBatch = vi.fn().mockResolvedValue([]);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: QuestionPracticeService,
          useValue: {
            loadRandomBatch,
            disabledBookNamesForQuery: vi.fn().mockResolvedValue([]),
            optionsFor: (question: QuestionPracticeItem) => question.options,
          },
        },
        {
          provide: QuestionAttemptService,
          useValue: {
            record: recordAttempt,
            startBatch: vi.fn().mockResolvedValue(new Map()),
          },
        },
        { provide: ConfigService, useValue: { localSampleDataEnabled: sampleMode } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  function createComponent(question: QuestionPracticeItem): QuestionQuizComponent {
    const component = TestBed.runInInjectionContext(() => new QuestionQuizComponent());
    component.questions.set([question]);
    return component;
  }

  it('reloads questions when sample mode is enabled', async () => {
    vi.useFakeTimers();
    const question = createQuestion('flashcard');
    loadRandomBatch.mockImplementation(async () => (sampleMode() ? [question] : []));
    const component = TestBed.runInInjectionContext(() => new QuestionQuizComponent());
    TestBed.flushEffects();
    await vi.advanceTimersByTimeAsync(250);
    sampleMode.set(true);
    TestBed.flushEffects();
    await vi.advanceTimersByTimeAsync(250);
    expect(component.questions()).toEqual([question]);
  });

  it('records flashcard, multiple-choice, and open responses', async () => {
    const flashcard = createComponent(createQuestion('flashcard'));
    flashcard.revealFlashcardAnswer();
    await flashcard.assessFlashcard(true);
    expect(recordAttempt).toHaveBeenLastCalledWith(
      expect.objectContaining({ userResponse: 'self-assessed: correct', isCorrect: true }),
    );

    const choice = createComponent(createQuestion('multiple-choice'));
    choice.selectOption(choice.currentOptions()[0]);
    await choice.submitChoice();
    expect(recordAttempt).toHaveBeenLastCalledWith(
      expect.objectContaining({ userResponse: 'Right choice', isCorrect: true }),
    );

    const open = createComponent(createQuestion('open'));
    open.freeResponse.set('  My own response  ');
    await open.submitOpenResponse();
    expect(recordAttempt).toHaveBeenLastCalledWith(
      expect.objectContaining({ userResponse: 'My own response', isCorrect: null }),
    );
  });
});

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
