import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { RelationDriveMapper } from '../model/relations-drive.mapper';
import { RelationRaw, RelationRecord } from '../model/relations-model';
import { RelationDriveRepository } from './relations-drive-repository';

@Injectable({ providedIn: 'root' })
export class RelationRepository extends LocalDomainRepositoryAbstract<RelationRecord> {
  private readonly mapper = inject(RelationDriveMapper);
  private readonly driveRepository = inject(RelationDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.relations;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(bookRow: number, total: number | null = null, onPage?: (retrieved: number) => void): Promise<RelationRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: RelationRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);
    const ownerBook = snapshot.book;

    const records = raws.map((raw) => this.withRemoteVersion({
      ...this.mapper.toRecord({ ...raw, bookId: raw.bookId || (ownerBook?.id ?? '') }),
      bookRow,
    }, raw));
    const persistable = records.filter((record) => record.bookId);

    return this.mergeRemoteRecords(persistable, snapshot);
  }


}
