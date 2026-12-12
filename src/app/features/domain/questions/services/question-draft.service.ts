import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DomainName } from '../../../catalog/book-detail/models/domain-sheet-config';

export interface QuestionDraft {
  bookId: string;
  sourceDomain: Exclude<DomainName, 'INDEX' | 'QUESTIONS'>;
  sourceRowId: string;
  sourceTerm: string;
  sourceText: string;
  page?: string;
  tags: string[];
  bookName?: string;
}

@Injectable({ providedIn: 'root' })
export class QuestionDraftService {
  private readonly router = inject(Router);
  private readonly draftSignal = signal<QuestionDraft | null>(null);
  readonly draft = this.draftSignal.asReadonly();

  async open(draft: QuestionDraft): Promise<void> {
    this.draftSignal.set(draft);
    await this.router.navigate(['/catalog', draft.bookId], {
      queryParams: { domain: 'QUESTIONS', entry: null },
      queryParamsHandling: 'merge',
    });
  }

  consume(bookId: string): QuestionDraft | null {
    const draft = this.draftSignal();
    if (!draft || draft.bookId !== bookId) return null;
    this.draftSignal.set(null);
    return draft;
  }
}
