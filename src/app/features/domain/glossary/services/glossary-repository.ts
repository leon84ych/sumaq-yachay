import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { GlossaryDriveMapper } from '../model/glossary-drive.mapper';
import { GlossaryRaw, GlossaryRecord } from '../model/glossary-model';
import { GlossaryDriveRepository } from './glossary-drive-repository';

@Injectable({ providedIn: 'root' })
export class GlossaryRepository extends LocalDomainRepositoryAbstract<GlossaryRecord> {
  private readonly mapper = inject(GlossaryDriveMapper);
  private readonly driveRepository = inject(GlossaryDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.glossary;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(bookRow: number, total: number | null = null, onPage?: (retrieved: number) => void): Promise<GlossaryRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: GlossaryRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);
    const ownerBook = snapshot.book;

    const records = raws.map((raw) => this.withRemoteVersion({
      ...this.mapper.toRecord({ ...raw, bookId: raw.bookId || (ownerBook?.id ?? '') }),
      bookRow,
    }, raw));
    const persistable = records.filter((record) => record.bookId);

    return this.mergeRemoteRecords(persistable, snapshot);
  }


}
