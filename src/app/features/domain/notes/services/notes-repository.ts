import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { NoteGASMapper } from '../model/notes-gas.mapper';
import { NoteRaw, NoteRecord } from '../model/notes-model';
import { NoteGASRepository } from './notes-gas-repository';

@Injectable({ providedIn: 'root' })
export class NoteRepository extends LocalDomainRepositoryAbstract<NoteRecord> {
  private readonly mapper = inject(NoteGASMapper);
  private readonly gasRepository = inject(NoteGASRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.notes;
  }

  protected get writeGateway() {
    return this.gasRepository;
  }

  async getDomain(
    bookRow: number,
    total: number | null = null,
    onPage?: (retrieved: number) => void,
  ): Promise<NoteRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: NoteRaw[] = await this.gasRepository.getDomain(bookRow, total, onPage);
    const records = raws.map((raw) => ({
      ...this.mapper.toRecord({ ...raw, bookId: raw.bookId || snapshot.book?.id || '' }),
      bookRow,
    }));
    return this.mergeRemoteRecords(records.filter((record) => record.bookId), snapshot);
  }
}