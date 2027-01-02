import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { QuoteDriveMapper } from '../model/quotes-drive.mapper';
import { QuoteRaw, QuoteRecord } from '../model/quotes-model';
import { QuoteDriveRepository } from './quotes-drive-repository';

@Injectable({
  providedIn: 'root',
})
export class QuoteRepository extends LocalDomainRepositoryAbstract<QuoteRecord> {
  private readonly mapper = inject(QuoteDriveMapper);
  private readonly driveRepository = inject(QuoteDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.quotes;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(bookRow: number, total: number | null = null, onPage?: (retrieved: number) => void): Promise<QuoteRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: QuoteRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);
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
