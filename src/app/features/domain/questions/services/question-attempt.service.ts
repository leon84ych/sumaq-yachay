import { Injectable, inject } from '@angular/core';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { QuestionAttempt } from '../model/question-attempt.model';
import { QuestionQuizSession, QuestionQuizSessionStatus } from '../model/question-attempt.model';
import { QuestionPracticeItem } from './question-practice.service';
import { QuizHistoryDriveService } from './quiz-history-drive.service';
import { GoogleAuthService } from '../../../authentication/services/google-auth-service';

export type NewQuestionAttempt = Omit<QuestionAttempt, 'id' | 'timestamp'> & {
  timestamp?: string;
};

export const QUIZ_HISTORY_PREVIEW_LENGTH = 120;

export interface QuestionHistoryItem {
  questionId: string;
  attempt?: QuestionAttempt;
  preview: string;
  sourceDomain: string;
  sourceTerm?: string;
}

export interface QuestionSessionHistory {
  session: QuestionQuizSession;
  total: number;
  graded: number;
  correct: number;
  ungraded: number;
  unattempted: number;
  score: number | null;
  items: QuestionHistoryItem[];
}

export interface QuestionBookHistory {
  bookId: string;
  bookName: string;
  bookAuthor: string;
  latest: QuestionSessionHistory | null;
  average: number | null;
  sessions: QuestionSessionHistory[];
}

@Injectable({ providedIn: 'root' })
export class QuestionAttemptService {
  private readonly dbService = inject(LocalDBService);
  private readonly drive = inject(QuizHistoryDriveService);
  private readonly auth = inject(GoogleAuthService);

  async record(attempt: NewQuestionAttempt): Promise<number> {
    const id = await this.dbService.indexedDB.questionAttempts.add({
      ...attempt,
      timestamp: attempt.timestamp ?? new Date().toISOString(),
    });
    if (attempt.sessionId) {
      await this.updateSessionAfterAttempt(attempt.sessionId);
      void this.saveToDrive(attempt.sessionId);
    }
    return id;
  }

  async listForBook(bookId: string): Promise<QuestionAttempt[]> {
    return this.dbService.indexedDB.questionAttempts.where('bookId').equals(bookId).toArray();
  }

  async startBatch(questions: readonly QuestionPracticeItem[]): Promise<Map<string, string>> {
    if (questions.length === 0) return new Map();
    const database = this.dbService.indexedDB;
    const batchId = crypto.randomUUID();
    const grouped = new Map<string, QuestionPracticeItem[]>();
    for (const question of questions) {
      grouped.set(question.bookId, [...(grouped.get(question.bookId) ?? []), question]);
    }
    const startedAt = new Date().toISOString();
    const questionSessions = new Map<string, string>();
    let abandonedSessions: QuestionQuizSession[] = [];

    await database.transaction(
      'rw',
      [database.quizSessions, database.questionAttempts],
      async () => {
        abandonedSessions = await database.quizSessions
          .where('status')
          .equals('in_progress')
          .toArray();
        for (const session of abandonedSessions) {
          const attempts = await database.questionAttempts
            .where('sessionId')
            .equals(session.id)
            .toArray();
          const attemptedIds = new Set(attempts.map((attempt) => attempt.questionId));
          if (attemptedIds.size === 0) {
            await database.quizSessions.delete(session.id);
            continue;
          }
          await database.quizSessions.put({
            ...session,
            status: 'abandoned',
            updatedAt: startedAt,
            syncStatus: 'pending',
            ownerEmail: session.ownerEmail ?? this.activeEmail(),
            questions: session.questions.filter((question) =>
              attemptedIds.has(question.questionId),
            ),
          });
        }
        for (const [bookId, bookQuestions] of grouped) {
          const sessionId = `${batchId}:${bookId}`;
          const first = bookQuestions[0];
          await database.quizSessions.put({
            id: sessionId,
            batchId,
            bookId,
            bookRow: first.bookRow,
            bookName: first.bookName ?? '',
            bookAuthor: first.bookAuthor ?? '',
            startedAt,
            status: 'in_progress',
            updatedAt: startedAt,
            syncStatus: 'pending',
            ownerEmail: this.activeEmail() || undefined,
            questions: bookQuestions.map((question) => {
              const preview = question.question.replace(/\s+/g, ' ').trim();
              return {
                questionId: question.id,
                preview: preview.slice(0, QUIZ_HISTORY_PREVIEW_LENGTH),
                sourceDomain: question.sourceDomain,
                sourceTerm: question.sourceTerm,
                type: question.type,
              };
            }),
          });
          for (const question of bookQuestions) questionSessions.set(question.id, sessionId);
        }
      },
    );
    for (const session of abandonedSessions) void this.saveToDrive(session.id);
    return questionSessions;
  }

  async abandonInProgress(): Promise<void> {
    const sessions = await this.dbService.indexedDB.quizSessions
      .where('status')
      .equals('in_progress')
      .toArray();
    const updatedAt = new Date().toISOString();
    for (const session of sessions) {
      const attempts = await this.dbService.indexedDB.questionAttempts
        .where('sessionId')
        .equals(session.id)
        .toArray();
      const attemptedIds = new Set(attempts.map((attempt) => attempt.questionId));
      if (attemptedIds.size === 0) {
        await this.dbService.indexedDB.quizSessions.delete(session.id);
        continue;
      }
      await this.dbService.indexedDB.quizSessions.put({
        ...session,
        status: 'abandoned',
        updatedAt,
        syncStatus: 'pending',
        ownerEmail: (session.ownerEmail ?? this.activeEmail()) || undefined,
        questions: session.questions.filter((question) => attemptedIds.has(question.questionId)),
      });
      void this.saveToDrive(session.id);
    }
  }

  async history(): Promise<QuestionBookHistory[]> {
    await this.drive
      .reconcile()
      .catch((error) => console.warn('Could not synchronize quiz history with Drive:', error));
    const database = this.dbService.indexedDB;
    const [sessions, attempts] = await Promise.all([
      database.quizSessions.toArray(),
      database.questionAttempts.toArray(),
    ]);
    const attemptsBySession = new Map<string, QuestionAttempt[]>();
    for (const attempt of attempts) {
      if (attempt.sessionId) {
        attemptsBySession.set(attempt.sessionId, [
          ...(attemptsBySession.get(attempt.sessionId) ?? []),
          attempt,
        ]);
      }
    }
    const grouped = new Map<string, QuestionSessionHistory[]>();
    for (const session of sessions) {
      const sessionAttempts = attemptsBySession.get(session.id) ?? [];
      const latestByQuestion = new Map<string, QuestionAttempt>();
      for (const attempt of sessionAttempts.sort((a, b) =>
        a.timestamp.localeCompare(b.timestamp),
      )) {
        latestByQuestion.set(attempt.questionId, attempt);
      }
      if (latestByQuestion.size === 0) continue;
      const items = session.questions
        .filter((question) => latestByQuestion.has(question.questionId))
        .map<QuestionHistoryItem>((question) => ({
          questionId: question.questionId,
          attempt: latestByQuestion.get(question.questionId),
          preview: question.preview,
          sourceDomain: question.sourceDomain,
          sourceTerm: question.sourceTerm,
        }));
      const attempted = items.filter(
        (item): item is QuestionHistoryItem & { attempt: QuestionAttempt } => !!item.attempt,
      );
      const graded = attempted.filter((item) => item.attempt.isCorrect !== null);
      const correct = graded.filter((item) => item.attempt.isCorrect === true);
      const history: QuestionSessionHistory = {
        session,
        total: session.questions.length,
        graded: graded.length,
        correct: correct.length,
        ungraded: attempted.length - graded.length,
        unattempted: items.length - attempted.length,
        score: graded.length ? Math.round((correct.length / graded.length) * 100) : null,
        items,
      };
      grouped.set(session.bookId, [...(grouped.get(session.bookId) ?? []), history]);
    }

    return [...grouped.entries()].map(([bookId, groupedSessions]) => {
      const sessions = groupedSessions.sort((a, b) =>
        b.session.startedAt.localeCompare(a.session.startedAt),
      );
      const completedScores = sessions
        .filter((item) => item.session.status === 'completed' && item.score !== null)
        .slice(0, 5)
        .map((item) => item.score as number);
      return {
        bookId,
        bookName: sessions[0]?.session.bookName ?? '',
        bookAuthor: sessions[0]?.session.bookAuthor ?? '',
        latest: sessions[0] ?? null,
        average: completedScores.length
          ? Math.round(
              completedScores.reduce((sum, score) => sum + score, 0) / completedScores.length,
            )
          : null,
        sessions,
      };
    });
  }

  private async updateSessionAfterAttempt(sessionId: string): Promise<void> {
    const database = this.dbService.indexedDB;
    const session = await database.quizSessions.get(sessionId);
    if (!session || session.status !== 'in_progress') return;
    const attempts = await database.questionAttempts.where('sessionId').equals(sessionId).toArray();
    const answered = new Set(attempts.map((attempt) => attempt.questionId));
    const completed = answered.size >= session.questions.length;
    const updatedAt = new Date().toISOString();
    await database.quizSessions.update(sessionId, {
      status: completed ? ('completed' as QuestionQuizSessionStatus) : session.status,
      ...(completed ? { completedAt: updatedAt } : {}),
      updatedAt,
      syncStatus: 'pending',
    });
  }

  private async saveToDrive(sessionId: string): Promise<void> {
    try {
      await this.drive.save(sessionId);
    } catch (error) {
      console.warn(`Could not persist quiz session "${sessionId}" to Drive:`, error);
    }
  }

  private activeEmail(): string {
    return this.auth.currentUser()?.email.trim().toLowerCase() ?? '';
  }
}
