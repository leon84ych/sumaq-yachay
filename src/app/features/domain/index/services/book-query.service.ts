import { inject, Injectable, Injector } from '@angular/core';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { BookRecord } from '../../../catalog/book/models/book-item.model';
import { BookDriveRepository } from '../../../catalog/book/services/book-drive-repository';
import { ConfigService } from '../../../../core/services/config/config.service';
import { GoogleAuthService } from '../../../authentication/services/google-auth-service';

@Injectable({
  providedIn: 'root',
})
export class BookQueryService {
  private appDb = inject(LocalDBService);
  private injector = inject(Injector);

  async getBookRecord(bookId: string): Promise<BookRecord | undefined> {
    try {
      const book = await this.appDb.indexedDB.books.where('id').equals(bookId).first();
      return book?.row ? book : await this.restoreFromCatalog(bookId, book);
    } catch (error) {
      console.error(`Error retrieving book record for book with ID ${bookId}:`, error);
      throw error;
    }
  }

  /** The local cache can lose a book (or its catalog row) while its entries remain. */
  private async restoreFromCatalog(
    bookId: string,
    local: BookRecord | undefined,
  ): Promise<BookRecord | undefined> {
    if (
      this.injector.get(ConfigService).isLocalSampleDataEnabled() ||
      !this.injector.get(GoogleAuthService).idToken()
    ) {
      return local;
    }
    try {
      const remote = await this.injector.get(BookDriveRepository).getBookItem(bookId);
      const restored = local ? { ...local, row: remote.row } : remote;
      await this.appDb.indexedDB.books.put(restored);
      return restored;
    } catch (error) {
      console.warn(`Could not restore book "${bookId}" from the Drive catalog:`, error);
      return local;
    }
  }
}
