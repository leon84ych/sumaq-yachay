import { QuestionType } from '../../../domain/questions/model/questions-model';

export interface QuestionAttempt {
  id?: number;
  sessionId?: string;
  questionId: string;
  bookId: string;
  bookRow: number;
  timestamp: string;
  userResponse: string;
  isCorrect: boolean | null;
  type: QuestionType;
  questionPreview?: string;
  sourceDomain?: string;
  sourceTerm?: string;
}

export type QuestionQuizSessionStatus = 'in_progress' | 'completed' | 'abandoned';

export interface QuestionQuizSessionQuestion {
  questionId: string;
  preview: string;
  sourceDomain: string;
  sourceTerm?: string;
  type: QuestionType;
}

export interface QuestionQuizSession {
  id: string;
  batchId: string;
  bookId: string;
  bookRow: number;
  bookName: string;
  bookAuthor: string;
  startedAt: string;
  completedAt?: string;
  status: QuestionQuizSessionStatus;
  questions: QuestionQuizSessionQuestion[];
  updatedAt?: string;
  syncStatus?: 'pending' | 'synced' | 'error';
  driveItemId?: string;
  driveItemRow?: number;
  ownerEmail?: string;
}
