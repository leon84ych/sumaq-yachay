import { inject, Injectable } from '@angular/core';
import { LocalDBService } from '../../../../shared/local-db/local-db.service';
import { NoteRecord } from '../model/notes-model';

@Injectable({ providedIn: 'root' })
export class NoteQueryService {
  private readonly database = inject(LocalDBService).indexedDB;

  getNotesByBookId(bookId: string): Promise<NoteRecord[]> {
    return this.database.notes.where('bookId').equals(bookId).toArray();
  }

  async getAllowedTags(bookId: string): Promise<string[]> {
    const tags = await this.database.tags.where('bookId').equals(bookId).toArray();
    return tags.map((tag) => tag.name);
  }
}