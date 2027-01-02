import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { PassageDriveMapper } from '../model/passages-drive.mapper';
import { PassageRaw, PassageRecord } from '../model/passages-model';
import { PassageDriveRepository } from './passages-drive-repository';

@Injectable({
  providedIn: 'root',
})
export class PassageRepository extends LocalDomainRepositoryAbstract<PassageRecord> {
  private readonly mapper = inject(PassageDriveMapper);
  private readonly driveRepository = inject(PassageDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.passages;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(bookRow: number, total: number | null = null, onPage?: (retrieved: number) => void): Promise<PassageRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const ownerBook = snapshot.book;
    const raws: PassageRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);

    // Rows from Drive may omit the owning book; the fetch argument is the source of truth.
    const records = raws.map((raw) => this.withRemoteVersion({
      ...this.mapper.toRecord({ ...raw, bookId: raw.bookId || (ownerBook?.id ?? '') }),
      bookRow,
    }, raw));
    const persistable = records.filter((record) => record.bookId);

    return this.mergeRemoteRecords(persistable, snapshot);
  }


}
