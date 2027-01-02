import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { QuestionDriveMapper } from '../model/questions-drive.mapper';
import { QuestionRaw, QuestionRecord } from '../model/questions-model';
import { QuestionDriveRepository } from './questions-drive-repository';

@Injectable({ providedIn: 'root' })
export class QuestionRepository extends LocalDomainRepositoryAbstract<QuestionRecord> {
  private readonly mapper = inject(QuestionDriveMapper);
  private readonly driveRepository = inject(QuestionDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.questions;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(bookRow: number, total: number | null = null, onPage?: (retrieved: number) => void): Promise<QuestionRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: QuestionRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);
    const ownerBook = snapshot.book;

    const records = raws.map((raw) => this.withRemoteVersion({
      ...this.mapper.toRecord({ ...raw, bookId: raw.bookId || (ownerBook?.id ?? '') }),
      bookRow,
    }, raw));
    const persistable = records.filter((record) => record.bookId);

    return this.mergeRemoteRecords(persistable, snapshot);
  }


}
