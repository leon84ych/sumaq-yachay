import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { PlaceDriveMapper } from '../model/places-drive.mapper';
import { PlaceRaw, PlaceRecord } from '../model/places-model';
import { PlaceDriveRepository } from './places-drive-repository';

@Injectable({ providedIn: 'root' })
export class PlaceRepository extends LocalDomainRepositoryAbstract<PlaceRecord> {
  private readonly mapper = inject(PlaceDriveMapper);
  private readonly driveRepository = inject(PlaceDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.places;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(
    bookRow: number,
    total: number | null = null,
    onPage?: (retrieved: number) => void,
  ): Promise<PlaceRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: PlaceRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);
    const ownerBook = snapshot.book;

    const records = raws.map((raw) => this.withRemoteVersion({
      ...this.mapper.toRecord({ ...raw, bookId: raw.bookId || (ownerBook?.id ?? '') }),
      bookRow,
    }, raw));
    const persistable = records.filter((record) => record.bookId);

    return this.mergeRemoteRecords(persistable, snapshot);
  }
}
