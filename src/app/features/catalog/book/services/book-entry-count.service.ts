import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { BookDriveRepository } from './book-drive-repository';
import { BookRecord } from '../models/book-item.model';
import {
  BOOK_ENTRY_COUNT_CHANGED_EVENT,
  BOOK_ENTRY_COUNT_UPDATED_EVENT,
} from './book-entry-count.events';
import { QUIZ_HISTORY_DOMAIN } from '../../book-detail/models/domain-sheet-config';
import { USE_BACKEND_DOMAIN_API } from '../../../../core/infrastructure/be-api/be-domain-mode';

interface CountChangeDetail {
  bookId: string;
  operation: 'create' | 'delete';
}

@Injectable({ providedIn: 'root' })
export class BookEntryCountService {
  private readonly database = inject(LocalDBService).indexedDB;
  private readonly books = inject(BookDriveRepository);
  private readonly document = inject(DOCUMENT);
  private readonly usesBackend = inject(USE_BACKEND_DOMAIN_API);
  private readonly operations = new Map<string, Promise<number>>();

  constructor() {
    this.document.defaultView?.addEventListener(BOOK_ENTRY_COUNT_CHANGED_EVENT, (event) => {
      const detail = (event as CustomEvent<CountChangeDetail>).detail;
      if (!detail) return;
      const operation =
        detail.operation === 'create'
          ? this.applyCreateDelta(detail.bookId)
          : this.applyDeleteDelta(detail.bookId);
      void operation.catch((error) =>
        console.warn(`Could not update entry count for "${detail.bookId}":`, error),
      );
    });
  }

  async recalculate(bookRow: number): Promise<number> {
    const book = await this.database.books.where('row').equals(bookRow).first();
    if (this.usesBackend) return book?.count ?? 0;
    const key = book?.id ?? `row:${bookRow}`;
    return this.enqueue(key, async () => {
      return this.recalculateBook(bookRow, book);
    });
  }

  applyCreateDelta(bookId: string): Promise<number> {
    return this.applyDelta(bookId, 1);
  }

  applyDeleteDelta(bookId: string): Promise<number> {
    return this.applyDelta(bookId, -1);
  }

  async recalculateBooks(bookRows: readonly number[]): Promise<void> {
    for (const row of [...new Set(bookRows)].filter((value) => value > 0)) {
      await this.recalculate(row).catch((error) =>
        console.warn(`Could not recalculate entry count for catalog row ${row}:`, error),
      );
    }
  }

  private applyDelta(bookId: string, delta: number): Promise<number> {
    return this.enqueue(bookId, async () => {
      const book = await this.database.books.get(bookId);
      if (!book) return 0;
      if (book.count == null) return this.recalculateBook(book.row, book);
      const count = Math.max(0, book.count + delta);
      await this.persist(bookId, count);
      return count;
    });
  }

  private async persist(bookId: string, count: number): Promise<void> {
    const book = await this.database.books.get(bookId);
    if (!book) return;
    const updated = { ...book, count };
    await this.database.books.put(updated);
    if (!this.usesBackend) {
      const response = await this.books.updateItem(updated);
      if (response.data && response.data.count !== count) {
        await this.database.books.put({ ...updated, count: response.data.count ?? count });
        count = response.data.count ?? count;
      }
    }
    this.document.defaultView?.dispatchEvent(
      new CustomEvent(BOOK_ENTRY_COUNT_UPDATED_EVENT, {
        detail: { bookId, count },
      }),
    );
  }

  private async recalculateBook(bookRow: number, existing?: BookRecord): Promise<number> {
    const info = await this.books.getBookInfo(bookRow);
    const total = info.data.domains
      .filter((domain) => domain.id.toUpperCase() !== QUIZ_HISTORY_DOMAIN)
      .reduce((count, domain) => count + Math.max(0, Number(domain.count) || 0), 0);
    const book = existing ?? (await this.database.books.where('row').equals(bookRow).first());
    if (book && book.count !== total) await this.persist(book.id, total);
    return total;
  }

  private enqueue(bookId: string, operation: () => Promise<number>): Promise<number> {
    const previous = this.operations.get(bookId) ?? Promise.resolve(0);
    const next = previous.catch(() => 0).then(operation);
    this.operations.set(bookId, next);
    void next.finally(() => {
      if (this.operations.get(bookId) === next) this.operations.delete(bookId);
    });
    return next;
  }
}
