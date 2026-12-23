// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { QuestionAttempt, QuestionQuizSession } from '../model/question-attempt.model';
import { QuestionAttemptService, QUIZ_HISTORY_PREVIEW_LENGTH } from './question-attempt.service';
import { QuestionPracticeItem } from './question-practice.service';
import { QuizHistoryDriveService } from './quiz-history-drive.service';
import { GoogleAuthService } from '../../../authentication/services/google-auth-service';

describe('QuestionAttemptService', () => {
  let attempts: QuestionAttempt[];
  let sessions: QuestionQuizSession[];

  beforeEach(() => {
    TestBed.resetTestingModule();
    attempts = [];
    sessions = [];
    TestBed.configureTestingModule({
      providers: [
        QuestionAttemptService,
        {
          provide: QuizHistoryDriveService,
          useValue: {
            save: vi.fn().mockResolvedValue(undefined),
            reconcile: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: LocalDBService,
          useValue: { indexedDB: createDatabase(attempts, sessions) },
        },
        {
          provide: GoogleAuthService,
          useValue: { currentUser: () => ({ email: 'reader@example.com' }) },
        },
      ],
    });
  });

  it('writes attempt data to the local attempt table with an ISO timestamp', async () => {
    const service = TestBed.inject(QuestionAttemptService);

    const attemptId = await service.record({
      questionId: 'question-1',
      bookId: 'book-1',
      bookRow: 4,
      type: 'open',
      userResponse: 'My response',
      isCorrect: null,
    });

    expect(attemptId).toBe(1);
    expect(attempts[0]).toMatchObject({
      questionId: 'question-1',
      bookId: 'book-1',
      bookRow: 4,
      type: 'open',
      userResponse: 'My response',
      isCorrect: null,
      timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
  });

  it('groups a random batch into one session per book and abandons active sessions', async () => {
    const service = TestBed.inject(QuestionAttemptService);
    sessions.push(createSession('previous', 'book-1', 'in_progress'));

    const sessionIds = await service.startBatch([
      createQuestion('q1', 'book-1'),
      createQuestion('q2', 'book-1'),
      createQuestion('q3', 'book-2'),
    ]);

    expect(sessions.some((session) => session.id === 'previous')).toBe(false);
    expect(sessions).toHaveLength(2);
    expect(sessionIds.get('q1')).toBe(sessionIds.get('q2'));
    expect(sessionIds.get('q3')).not.toBe(sessionIds.get('q1'));
  });

  it('completes a session after all of its questions have an attempt', async () => {
    const service = TestBed.inject(QuestionAttemptService);
    const sessionIds = await service.startBatch([
      createQuestion('q1', 'book-1'),
      createQuestion('q2', 'book-1'),
    ]);

    await service.record(createAttempt('q1', sessionIds.get('q1')!));
    expect(sessions[0].status).toBe('in_progress');
    await service.record(createAttempt('q2', sessionIds.get('q2')!, false));

    expect(sessions[0].status).toBe('completed');
    expect(sessions[0].completedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('uses the latest attempt and excludes ungraded answers from scores', async () => {
    const service = TestBed.inject(QuestionAttemptService);
    const session = createSession('session-1', 'book-1', 'completed');
    session.questions = [
      { questionId: 'q1', preview: 'First', sourceDomain: 'CONCEPTS', type: 'open' },
      { questionId: 'q2', preview: 'Second', sourceDomain: 'QUOTES', type: 'open' },
    ];
    sessions.push(session);
    attempts.push(
      { ...createAttempt('q1', session.id, true), id: 1, timestamp: '2026-01-01T00:00:00Z' },
      { ...createAttempt('q1', session.id, false), id: 2, timestamp: '2026-01-02T00:00:00Z' },
      { ...createAttempt('q2', session.id, null), id: 3, timestamp: '2026-01-03T00:00:00Z' },
    );

    const [book] = await service.history();

    expect(book.latest).toMatchObject({ graded: 1, correct: 0, ungraded: 1, score: 0 });
    expect(book.latest?.items).toHaveLength(2);
    expect(book.latest?.items.find((item) => item.attempt?.questionId === 'q1')?.attempt?.id).toBe(
      2,
    );
  });

  it('omits sessions with no attempted questions from history', async () => {
    const service = TestBed.inject(QuestionAttemptService);
    const session = createSession('session-1', 'book-1', 'abandoned');
    session.questions = [
      { questionId: 'q1', preview: 'First', sourceDomain: 'CONCEPTS', type: 'open' },
    ];
    sessions.push(session);

    await expect(service.history()).resolves.toEqual([]);
  });

  it('does not abandon a session when no new questions were loaded', async () => {
    const service = TestBed.inject(QuestionAttemptService);
    sessions.push(createSession('previous', 'book-1', 'in_progress'));

    await service.startBatch([]);

    expect(sessions[0].status).toBe('in_progress');
  });

  it('limits stored question previews to the configurable maximum', async () => {
    const service = TestBed.inject(QuestionAttemptService);
    const longQuestion = createQuestion('q1', 'book-1');
    longQuestion.question = 'x'.repeat(QUIZ_HISTORY_PREVIEW_LENGTH + 25);

    await service.startBatch([longQuestion]);

    expect(sessions[0].questions[0].preview).toHaveLength(QUIZ_HISTORY_PREVIEW_LENGTH);
  });
});

function createQuestion(id: string, bookId: string): QuestionPracticeItem {
  return {
    id,
    bookId,
    bookRow: 1,
    itemRow: 1,
    aiGenerated: false,
    question: `Question ${id}`,
    answer: '',
    type: 'open',
    sourceDomain: 'CONCEPTS',
    contributor: 'author',
    syncStatus: 'synced',
    tags: [],
    options: [],
    bookName: `Book ${bookId}`,
    bookAuthor: 'Author',
  };
}

function createAttempt(
  questionId: string,
  sessionId: string,
  isCorrect: boolean | null = true,
): Omit<QuestionAttempt, 'id'> {
  return {
    questionId,
    sessionId,
    bookId: 'book-1',
    bookRow: 1,
    timestamp: new Date().toISOString(),
    userResponse: 'Answer',
    isCorrect,
    type: 'open',
  };
}

function createSession(
  id: string,
  bookId: string,
  status: QuestionQuizSession['status'],
): QuestionQuizSession {
  return {
    id,
    batchId: id,
    bookId,
    bookRow: 1,
    bookName: 'Book',
    bookAuthor: 'Author',
    startedAt: '2026-01-01T00:00:00Z',
    status,
    questions: [],
  };
}

function createDatabase(attempts: QuestionAttempt[], sessions: QuestionQuizSession[]) {
  const questionAttempts = {
    add: vi.fn(async (attempt: QuestionAttempt) => {
      const id = attempts.length + 1;
      attempts.push({ ...attempt, id });
      return id;
    }),
    toArray: vi.fn(async () => [...attempts]),
    where: vi.fn((field: 'bookId' | 'sessionId') => ({
      equals: (value: string) => ({
        toArray: async () => attempts.filter((attempt) => attempt[field] === value),
      }),
    })),
  };
  const quizSessions = {
    put: vi.fn(async (session: QuestionQuizSession) => {
      const index = sessions.findIndex((candidate) => candidate.id === session.id);
      if (index >= 0) sessions[index] = session;
      else sessions.push(session);
      return session.id;
    }),
    get: vi.fn(async (id: string) => sessions.find((session) => session.id === id)),
    delete: vi.fn(async (id: string) => {
      const index = sessions.findIndex((session) => session.id === id);
      if (index >= 0) sessions.splice(index, 1);
    }),
    update: vi.fn(async (id: string, changes: Partial<QuestionQuizSession>) => {
      const session = sessions.find((candidate) => candidate.id === id);
      if (session) Object.assign(session, changes);
      return session ? 1 : 0;
    }),
    toArray: vi.fn(async () => [...sessions]),
    where: vi.fn((field: 'status') => ({
      equals: (value: string) => ({
        toArray: async () => sessions.filter((session) => session[field] === value),
        modify: async (changes: Partial<QuestionQuizSession>) => {
          sessions
            .filter((session) => session[field] === value)
            .forEach((session) => Object.assign(session, changes));
        },
      }),
    })),
  };
  return {
    questionAttempts,
    quizSessions,
    transaction: vi.fn(async (_mode, _tables, callback) => callback()),
  };
}
