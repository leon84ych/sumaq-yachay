import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { NoteDriveMapper } from '../model/notes-drive.mapper';
import { NoteRaw, NoteRecord } from '../model/notes-model';
import { NoteDriveRepository } from './notes-drive-repository';

@Injectable({ providedIn: 'root' })
export class NoteRepository extends LocalDomainRepositoryAbstract<NoteRecord> {
  private readonly mapper = inject(NoteDriveMapper);
  private readonly driveRepository = inject(NoteDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.notes;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(
    bookRow: number,
    total: number | null = null,
    onPage?: (retrieved: number) => void,
  ): Promise<NoteRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: NoteRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);
    const records = raws.map((raw) => this.withRemoteVersion({
      ...this.mapper.toRecord({ ...raw, bookId: raw.bookId || snapshot.book?.id || '' }),
      bookRow,
    }, raw));
    return this.mergeRemoteRecords(records.filter((record) => record.bookId), snapshot);
  }
}