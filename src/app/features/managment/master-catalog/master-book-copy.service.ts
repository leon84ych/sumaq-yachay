import { Injectable, inject } from '@angular/core';
import { BeAuthApiService } from '../../../core/infrastructure/be-api/be-auth-api.service';
import { BeBookApiService } from '../../../core/infrastructure/be-api/be-book-api.service';
import { BookDriveMapper } from '../../catalog/book/models/book-drive.mapper';
import { BookService } from '../../catalog/book/services/book.service';
import { MasterCatalogApiService } from './master-catalog-api.service';

export interface MasterCopyResult {
  messageKey: string;
  /** Set only when the personal book is available locally. */
  bookId?: string;
}

/** Adds a shared book to the personal catalog and mirrors the copy locally. */
@Injectable({ providedIn: 'root' })
export class MasterBookCopyService {
  private readonly api = inject(MasterCatalogApiService);
  private readonly auth = inject(BeAuthApiService);
  private readonly books = inject(BookService);
  private readonly backendBooks = inject(BeBookApiService);
  private readonly mapper = inject(BookDriveMapper);

  async copy(masterId: string, userId: string): Promise<MasterCopyResult> {
    const personalBook = await this.api.copy(masterId);
    const sessionChanged = { messageKey: 'MASTER.COPY_SESSION_CHANGED' };
    if (this.auth.session()?.id !== userId) return sessionChanged;
    const success = { messageKey: 'MASTER.COPY_SUCCESS', bookId: personalBook.id };
    try {
      await this.books.cacheBackendCopy(
        this.mapper.toRecord(this.backendBooks.normalize(personalBook)),
      );
      return this.auth.session()?.id === userId ? success : sessionChanged;
    } catch (error) {
      console.error('The personal book was created but could not be cached:', error);
    }
    try {
      await this.books.mergeFromRemote();
      if (this.auth.session()?.id !== userId) return sessionChanged;
      if (personalBook.id && this.books.items().some((item) => item.id === personalBook.id)) {
        return success;
      }
    } catch (error) {
      console.error('Could not refresh the personal catalog:', error);
    }
    return { messageKey: 'MASTER.COPY_CACHE_ERROR' };
  }
}
