import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { BookEventDriveMapper } from '../model/book-events-drive.mapper';
import { BookEventRaw, EventRecord } from '../model/event-model';
import { BookEventDriveRepository } from './book-events-drive-repository';

@Injectable({ providedIn: 'root' })
export class BookEventRepository extends LocalDomainRepositoryAbstract<EventRecord> {
  private readonly mapper = inject(BookEventDriveMapper);
  private readonly driveRepository = inject(BookEventDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.bookEvents;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(bookRow: number, total: number | null = null, onPage?: (retrieved: number) => void): Promise<EventRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: BookEventRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);
    const ownerBook = snapshot.book;

    const records = raws.map((raw, index) => {
      const record = this.mapper.toRecord({
        ...raw,
        bookId: raw.bookId || (ownerBook?.id ?? ''),
        itemRow: raw.itemRow || index + 1,
      });
      return this.withRemoteVersion({ ...record, bookRow }, raw);
    });
    const persistable = records.filter((record) => record.bookId);

    return this.mergeRemoteRecords(persistable, snapshot);
  }


}
