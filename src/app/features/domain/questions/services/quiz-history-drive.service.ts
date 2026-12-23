import { DOCUMENT } from '@angular/common';
import { DestroyRef, effect, inject, Injectable } from '@angular/core';
import { ConfigService } from '../../../../core/services/config/config.service';
import {
  DOMAIN_API,
  DomainApiPort,
  PERSISTENCE_PAGE_SIZE,
} from '../../../../core/infrastructure/persistence-api.port';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { GoogleAuthService } from '../../../authentication/services/google-auth-service';
import {
  QUIZ_HISTORY_DOMAIN,
  QUIZ_HISTORY_HEADERS,
} from '../../../catalog/book-detail/models/domain-sheet-config';
import {
  QuestionAttempt,
  QuestionQuizSession,
  QuestionQuizSessionQuestion,
} from '../model/question-attempt.model';
import { QuestionType } from '../model/questions-model';

interface RemoteQuizAttempt {
  questionId: string;
  timestamp: string;
  isCorrect: boolean | null;
  type: QuestionType;
}

interface RemoteQuizSession {
  id: string;
  sessionId: string;
  batchId: string;
  bookName: string;
  bookAuthor: string;
  startedAt: string;
  completedAt?: string;
  updatedAt?: string;
  status: QuestionQuizSession['status'];
  questions: QuestionQuizSessionQuestion[];
  attempts: RemoteQuizAttempt[];
  itemRow?: number;
}

@Injectable({ providedIn: 'root' })
export class QuizHistoryDriveService {
  private readonly database = inject(LocalDBService).indexedDB;
  private readonly api = inject<DomainApiPort<Record<string, unknown>>>(DOMAIN_API);
  private readonly auth = inject(GoogleAuthService);
  private readonly config = inject(ConfigService);
  private readonly ensuredRows = new Set<number>();
  private readonly syncing = new Map<string, Promise<void>>();
  private readonly destroyRef = inject(DestroyRef);
  private readonly window = inject(DOCUMENT).defaultView;

  constructor() {
    const resume = () => {
      void this.reconcile().catch((error) =>
        console.warn('Could not synchronize quiz history with Drive:', error),
      );
    };
    this.window?.addEventListener('online', resume);
    this.destroyRef.onDestroy(() => this.window?.removeEventListener('online', resume));
    effect(() => {
      this.auth.idToken();
      this.auth.currentUser();
      this.config.localSampleDataEnabled();
      resume();
    });
  }

  async save(sessionId: string): Promise<void> {
    if (!this.canSync()) return;
    const previous = this.syncing.get(sessionId) ?? Promise.resolve();
    const operation = previous
      .catch(() => undefined)
      .then(() => this.saveNow(sessionId))
      .finally(() => {
        if (this.syncing.get(sessionId) === operation) this.syncing.delete(sessionId);
      });
    this.syncing.set(sessionId, operation);
    return operation;
  }

  async reconcile(): Promise<void> {
    if (!this.canSync()) return;
    const ownerEmail = this.activeEmail();
    const pending = await this.database.quizSessions
      .filter(
        (session) =>
          session.syncStatus !== 'synced' &&
          !!ownerEmail &&
          session.ownerEmail?.toLowerCase() === ownerEmail,
      )
      .toArray();
    const syncResults = await Promise.allSettled(pending.map((session) => this.save(session.id)));
    for (const result of syncResults) {
      if (result.status === 'rejected') {
        console.warn('Could not persist pending quiz history to Drive:', result.reason);
      }
    }

    const books = await this.database.books.toArray();
    for (const book of books) {
      if (!(await this.hasSheet(book.row))) continue;
      for await (const raw of this.pages(book.row)) {
        await this.mergeRemote(raw, book.id, book.row);
      }
    }
  }

  private canSync(): boolean {
    return !this.config.isLocalSampleDataEnabled() && !!this.auth.idToken() && !!this.activeEmail();
  }

  private async saveNow(sessionId: string): Promise<void> {
    const [session, attempts] = await Promise.all([
      this.database.quizSessions.get(sessionId),
      this.database.questionAttempts.where('sessionId').equals(sessionId).toArray(),
    ]);
    if (!session || attempts.length === 0) return;
    const ownerEmail = this.activeEmail();
    if (!ownerEmail || session.ownerEmail?.toLowerCase() !== ownerEmail) {
      throw new Error('Quiz history belongs to a different Google account.');
    }
    await this.database.quizSessions.update(sessionId, {
      syncStatus: 'pending',
      updatedAt: session.updatedAt ?? new Date().toISOString(),
    });
    try {
      await this.ensureSheet(session.bookRow);
      const payload = this.toPayload(session, attempts);
      let driveItemId = session.driveItemId;
      let driveItemRow = session.driveItemRow;
      if (driveItemId) {
        if (!driveItemRow) {
          driveItemRow = this.parseNumber((await this.findRemoteSession(session))?.['itemRow']);
        }
        await this.api.updateDomainItem(session.bookRow, session.bookId, QUIZ_HISTORY_DOMAIN, {
          ...payload,
          id: driveItemId,
          itemRow: driveItemRow ?? 0,
        });
      } else {
        driveItemId = await this.api.addDomainItem(
          session.bookRow,
          session.bookId,
          QUIZ_HISTORY_DOMAIN,
          payload,
        );
        driveItemRow = this.parseNumber((await this.findRemoteSession(session))?.['itemRow']);
      }
      await this.database.quizSessions.update(sessionId, {
        driveItemId,
        driveItemRow,
        syncStatus: 'synced',
        ownerEmail: this.activeEmail() || undefined,
      });
    } catch (error) {
      await this.database.quizSessions.update(sessionId, { syncStatus: 'error' });
      throw error;
    }
  }

  private async ensureSheet(bookRow: number): Promise<void> {
    if (this.ensuredRows.has(bookRow)) return;
    if (!(await this.hasSheet(bookRow))) {
      await this.api.createDomain(bookRow, QUIZ_HISTORY_DOMAIN, [...QUIZ_HISTORY_HEADERS]);
    }
    this.ensuredRows.add(bookRow);
  }

  private async hasSheet(bookRow: number): Promise<boolean> {
    const response = await this.api.getSheetNames(bookRow);
    return (
      response.status === 'success' &&
      response.data.sheets.some((sheet) => sheet.name.toUpperCase() === QUIZ_HISTORY_DOMAIN)
    );
  }

  private async *pages(bookRow: number) {
    for (let page = 1; ; page++) {
      const response = await this.api.getDomainPaginated(
        bookRow,
        QUIZ_HISTORY_DOMAIN,
        page,
        PERSISTENCE_PAGE_SIZE,
      );
      const rows = response.data?.rows ?? [];
      yield* rows;
      if (rows.length < PERSISTENCE_PAGE_SIZE) return;
    }
  }

  private async findRemoteSession(
    session: QuestionQuizSession,
  ): Promise<Record<string, unknown> | undefined> {
    for await (const raw of this.pages(session.bookRow)) {
      if (String(raw['sessionId'] ?? '') === session.id) return raw;
    }
    return undefined;
  }

  private async mergeRemote(
    raw: Record<string, unknown>,
    bookId: string,
    bookRow: number,
  ): Promise<void> {
    const remote = this.fromPayload(raw);
    const local = await this.database.quizSessions.get(remote.sessionId);
    const remoteUpdated = remote.updatedAt ?? remote.startedAt;
    if (
      local?.syncStatus === 'pending' ||
      (local?.updatedAt ?? local?.startedAt ?? '') > remoteUpdated
    )
      return;

    const session: QuestionQuizSession = {
      id: remote.sessionId,
      batchId: remote.batchId,
      bookId,
      bookRow,
      bookName: remote.bookName,
      bookAuthor: remote.bookAuthor,
      startedAt: remote.startedAt,
      completedAt: remote.completedAt,
      updatedAt: remote.updatedAt,
      status: remote.status,
      questions: remote.questions,
      driveItemId: remote.id,
      driveItemRow: remote.itemRow,
      syncStatus: 'synced',
      ownerEmail: this.activeEmail() || undefined,
    };
    const questionById = new Map(
      session.questions.map((question) => [question.questionId, question]),
    );
    const existing = await this.database.questionAttempts
      .where('sessionId')
      .equals(session.id)
      .toArray();
    const existingKeys = new Set(
      existing.map((attempt) => `${attempt.questionId}:${attempt.timestamp}`),
    );
    const attempts: QuestionAttempt[] = remote.attempts.flatMap((attempt) => {
      if (existingKeys.has(`${attempt.questionId}:${attempt.timestamp}`)) return [];
      const question = questionById.get(attempt.questionId);
      if (!question) return [];
      return [
        {
          sessionId: session.id,
          questionId: attempt.questionId,
          bookId,
          bookRow,
          timestamp: attempt.timestamp,
          userResponse: '',
          isCorrect: attempt.isCorrect,
          type: question.type,
          questionPreview: question.preview,
          sourceDomain: question.sourceDomain,
          sourceTerm: question.sourceTerm,
        },
      ];
    });
    await this.database.transaction(
      'rw',
      [this.database.quizSessions, this.database.questionAttempts],
      async () => {
        await this.database.quizSessions.put(session);
        if (attempts.length) await this.database.questionAttempts.bulkAdd(attempts);
      },
    );
  }

  private toPayload(
    session: QuestionQuizSession,
    attempts: QuestionAttempt[],
  ): Record<string, unknown> {
    const latest = new Map<string, QuestionAttempt>();
    for (const attempt of attempts.sort((a, b) => a.timestamp.localeCompare(b.timestamp))) {
      latest.set(attempt.questionId, attempt);
    }
    return {
      id: session.driveItemId ?? session.id,
      sessionId: session.id,
      batchId: session.batchId,
      bookId: session.bookId,
      bookName: session.bookName,
      bookAuthor: session.bookAuthor,
      startedAt: session.startedAt,
      completedAt: session.completedAt ?? '',
      updatedAt: session.updatedAt ?? session.startedAt,
      status: session.status,
      questions: JSON.stringify(
        session.questions.filter((question) => latest.has(question.questionId)),
      ),
      attempts: JSON.stringify(
        [...latest.values()].map((attempt) => ({
          questionId: attempt.questionId,
          timestamp: attempt.timestamp,
          isCorrect: attempt.isCorrect,
          type: attempt.type,
        })),
      ),
    };
  }

  private fromPayload(raw: Record<string, unknown>): RemoteQuizSession {
    const sessionId = String(raw['sessionId'] ?? '');
    if (!sessionId) throw new Error(`QUIZ_HISTORY row "${String(raw['id'])}" has no sessionId.`);
    const questions = this.parseJson<QuestionQuizSessionQuestion[]>(raw['questions']);
    const attempts = this.parseJson<RemoteQuizAttempt[]>(raw['attempts']);
    return {
      id: String(raw['id'] ?? sessionId),
      sessionId,
      batchId: String(raw['batchId'] ?? sessionId),
      bookName: String(raw['bookName'] ?? ''),
      bookAuthor: String(raw['bookAuthor'] ?? ''),
      startedAt: String(raw['startedAt'] ?? ''),
      completedAt: String(raw['completedAt'] ?? '') || undefined,
      updatedAt: String(raw['updatedAt'] ?? '') || undefined,
      status: this.parseStatus(raw['status']),
      questions: Array.isArray(questions) ? questions : [],
      attempts: Array.isArray(attempts) ? attempts : [],
      itemRow: this.parseNumber(raw['itemRow']),
    };
  }

  private parseJson<T>(value: unknown): T | null {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
      return JSON.parse(value) as T;
    } catch {
      throw new Error('QUIZ_HISTORY contains invalid JSON data.');
    }
  }

  private parseStatus(value: unknown): QuestionQuizSession['status'] {
    return value === 'completed' || value === 'abandoned' ? value : 'in_progress';
  }

  private parseNumber(value: unknown): number | undefined {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : undefined;
  }

  private activeEmail(): string {
    return this.auth.currentUser()?.email.trim().toLowerCase() ?? '';
  }
}
