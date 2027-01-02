import { inject, Injectable } from '@angular/core';
import { LocalDomainRepositoryAbstract } from '../../shared/domain-repository/local-domain-repository-abstract';
import { CharacterDriveMapper } from '../model/characters-drive.mapper';
import { CharacterRaw, CharacterRecord } from '../model/characters-model';
import { CharacterDriveRepository } from './characters-drive-repository';

@Injectable({ providedIn: 'root' })
export class CharacterRepository extends LocalDomainRepositoryAbstract<CharacterRecord> {
  private readonly mapper = inject(CharacterDriveMapper);
  private readonly driveRepository = inject(CharacterDriveRepository);

  protected get localTable() {
    return this.localDBService.indexedDB.characters;
  }

  protected get writeGateway() {
    return this.driveRepository;
  }

  async getDomain(bookRow: number, total: number | null = null, onPage?: (retrieved: number) => void): Promise<CharacterRecord[]> {
    const snapshot = await this.snapshotForRefresh(bookRow);
    const raws: CharacterRaw[] = await this.driveRepository.getDomain(bookRow, total, onPage);
    const ownerBook = snapshot.book;

    const records = raws.map((raw) => this.withRemoteVersion({
      ...this.mapper.toRecord({ ...raw, bookId: raw.bookId || (ownerBook?.id ?? '') }),
      bookRow,
    }, raw));
    const persistable = records.filter((record) => record.bookId);

    return this.mergeRemoteRecords(persistable, snapshot);
  }


}
