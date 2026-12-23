// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '../../../../core/services/config/config.service';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { GoogleAuthService } from '../../../authentication/services/google-auth-service';
import { QuestionAttempt, QuestionQuizSession } from '../model/question-attempt.model';
import { QuizHistoryDriveService } from './quiz-history-drive.service';

describe('QuizHistoryDriveService', () => {
  let session: QuestionQuizSession;
  let attempts: QuestionAttempt[];
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    session = {
      id: 'session-1',
      batchId: 'batch-1',
      bookId: 'book-1',
      bookRow: 7,
      bookName: 'Book',
      bookAuthor: 'Author',
      startedAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:01:00Z',
      status: 'completed',
      questions: [
        {
          questionId: 'question-1',
          preview: 'A short question preview',
          sourceDomain: 'CONCEPTS',
          sourceTerm: 'Term',
          type: 'multiple-choice',
        },
        {
          questionId: 'question-2',
          preview: 'This question was not attempted',
          sourceDomain: 'CONCEPTS',
          type: 'open',
        },
      ],
    };
    attempts = [
      {
        id: 1,
        sessionId: session.id,
        questionId: 'question-1',
        bookId: session.bookId,
        bookRow: session.bookRow,
        timestamp: '2026-01-01T00:00:30Z',
        userResponse: 'This private full response must not be uploaded',
        isCorrect: true,
        type: 'multiple-choice',
      },
    ];
    const update = vi.fn(async (_id: string, changes: Partial<QuestionQuizSession>) => {
      Object.assign(session, changes);
      return 1;
    });
    api = {
      getSheetNames: vi.fn().mockResolvedValue({
        status: 'success',
        data: { sheets: [{ index: 0, name: 'INDEX' }] },
      }),
      createDomain: vi.fn().mockResolvedValue({ status: 'success', data: {} }),
      addDomainItem: vi.fn().mockResolvedValue('drive-row-1'),
      updateDomainItem: vi.fn().mockResolvedValue(undefined),
      getDomainPaginated: vi.fn().mockResolvedValue({
        status: 'success',
        data: {
          rows: [{ id: 'drive-row-1', sessionId: session.id, itemRow: 2 }],
        },
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        QuizHistoryDriveService,
        { provide: DOMAIN_API, useValue: api },
        {
          provide: ConfigService,
          useValue: {
            isLocalSampleDataEnabled: () => false,
            localSampleDataEnabled: signal(false),
          },
        },
        {
          provide: GoogleAuthService,
          useValue: {
            idToken: () => 'token',
            currentUser: signal({ email: 'reader@example.com' }),
          },
        },
        {
          provide: LocalDBService,
          useValue: {
            indexedDB: {
              books: { toArray: vi.fn(async () => []) },
              quizSessions: {
                get: vi.fn(async () => session),
                update,
                filter: () => ({ toArray: async () => [] }),
              },
              questionAttempts: {
                where: () => ({ equals: () => ({ toArray: async () => attempts }) }),
              },
            },
          },
        },
      ],
    });
  });

  it('does not upload a session with no attempted questions', async () => {
    attempts = [];

    await TestBed.inject(QuizHistoryDriveService).save(session.id);

    expect(api['createDomain']).not.toHaveBeenCalled();
    expect(api['addDomainItem']).not.toHaveBeenCalled();
  });

  it('creates QUIZ_HISTORY and uploads compact session data without free responses', async () => {
    session.ownerEmail = 'reader@example.com';
    await TestBed.inject(QuizHistoryDriveService).save(session.id);

    expect(api['createDomain']).toHaveBeenCalledWith(
      session.bookRow,
      'QUIZ_HISTORY',
      expect.arrayContaining(['sessionId', 'questions', 'attempts']),
    );
    const payload = api['addDomainItem'].mock.calls[0][3] as Record<string, unknown>;
    expect(payload).toMatchObject({
      id: session.id,
      sessionId: session.id,
      status: 'completed',
    });
    expect(String(payload['attempts'])).not.toContain('userResponse');
    expect(String(payload['attempts'])).not.toContain('private full response');
    expect(String(payload['questions'])).not.toContain('question-2');
    expect(String(payload['questions'])).not.toContain('This question was not attempted');
    expect(session).toMatchObject({ driveItemId: 'drive-row-1', syncStatus: 'synced' });
  });

  it('does not upload quiz history owned by another account', async () => {
    session.ownerEmail = 'other@example.com';

    await expect(TestBed.inject(QuizHistoryDriveService).save(session.id)).rejects.toThrow(
      'different Google account',
    );

    expect(api['createDomain']).not.toHaveBeenCalled();
    expect(api['addDomainItem']).not.toHaveBeenCalled();
  });
});
