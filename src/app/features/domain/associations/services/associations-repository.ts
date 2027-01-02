import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { AssociationDriveMapper } from '../model/associations-drive.mapper';
import { AssociationRaw, AssociationRecord } from '../model/associations-model';
import { AssociationDriveRepository } from './associations-drive-repository';

@Injectable({ providedIn: 'root' })
export class AssociationRepository extends LocalDomainRepositoryAbstract<AssociationRecord> {
  private readonly mapper = inject(AssociationDriveMapper);
  private readonly driveRepository = inject(AssociationDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.associations;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(bookRow: number, total: number | null = null, onPage?: (retrieved: number) => void): Promise<AssociationRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: AssociationRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);
    const ownerBook = snapshot.book;

    const records = raws.map((raw) => this.withRemoteVersion({
      ...this.mapper.toRecord({ ...raw, bookId: raw.bookId || (ownerBook?.id ?? '') }),
      bookRow,
    }, raw));
    const persistable = records.filter((record) => record.bookId);

    return this.mergeRemoteRecords(persistable, snapshot);
  }


}
