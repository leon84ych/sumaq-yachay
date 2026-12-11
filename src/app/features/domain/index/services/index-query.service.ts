import { Injectable, inject } from '@angular/core';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { IndexRecord } from '../model/index-model';
import { BookRecord } from '../../../catalog/book/models/book-item.model';


@Injectable({
  providedIn: 'root'
})
export class IndexQueryService {
  private appDb = inject(LocalDBService);

  /**
   * Returns all index records for a specific book using its 'bookId'
   */
  async getIndicesByBookRow(bookId: string): Promise<IndexRecord[]> {
    try {
      // Query the DB for indices with the given 'bookId'
      const records = await this.appDb.indexedDB.indexes
        .where('bookId')
        .equals(bookId)
        .toArray();
      return records.filter(record => typeof record.name === 'string');
    } catch (error) {
      console.error(`Error retrieving indices for book with ID ${bookId}:`, error);
      throw error;
    }
  }


}