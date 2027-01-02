import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { ConceptDriveMapper } from '../model/concepts-drive.mapper';
import { ConceptRaw, ConceptRecord } from '../model/concepts-model';
import { ConceptDriveRepository } from './concepts-drive-repository';

@Injectable({
  providedIn: 'root',
})
export class ConceptRepository extends LocalDomainRepositoryAbstract<ConceptRecord> {
  private readonly mapper = inject(ConceptDriveMapper);
  private readonly driveRepository = inject(ConceptDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.concepts;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(bookRow: number, total: number | null = null, onPage?: (retrieved: number) => void): Promise<ConceptRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: ConceptRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);
    const ownerBook = snapshot.book;

    // Rows from Drive may omit the owning book; the fetch argument is the source of truth.
    const records = raws.map((raw) => this.withRemoteVersion({
      ...this.mapper.toRecord({ ...raw, bookId: raw.bookId || (ownerBook?.id ?? '') }),
      bookRow,
    }, raw));
    const persistable = records.filter((record) => record.bookId);

    return this.mergeRemoteRecords(persistable, snapshot);
  }


}
