import { inject, Injectable } from '@angular/core';
import { ConfigService } from '../../../../core/services/config/config.service';
import { BookRecord } from '../../../catalog/book/models/book-item.model';
import { BookQueryService } from '../../index/services/book-query.service';
import { NoteRecord } from '../model/notes-model';
import { NoteQueryService } from './notes-query.service';
import { NoteRepository } from './notes-repository';

@Injectable({ providedIn: 'root' })
export class NoteDataService {
  private readonly repository = inject(NoteRepository);
  private readonly bookQuery = inject(BookQueryService);
  private readonly query = inject(NoteQueryService);
  private readonly config = inject(ConfigService);

  async getRecords(bookId: string): Promise<NoteRecord[]> {
    const notes = await this.query.getNotesByBookId(bookId);
    if (notes.length > 0 || this.config.isLocalSampleDataEnabled()) return notes;
    const book = await this.bookQuery.getBookRecord(bookId);
    if (!book?.row) throw new Error('Book record is missing row.');
    return this.repository.getDomain(book.row);
  }

  getBookRecord(bookId: string): Promise<BookRecord | undefined> {
    return this.bookQuery.getBookRecord(bookId);
  }

  getAllowedTags(bookId: string): Promise<string[]> {
    return this.query.getAllowedTags(bookId);
  }
}