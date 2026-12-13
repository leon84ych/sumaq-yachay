import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { ConceptDriveMapper } from '../model/concepts-drive.mapper';
import { ConceptRaw, ConceptRawValues, ConceptRecord } from '../model/concepts-model';

@Injectable({
  providedIn: 'root',
})
export class ConceptDriveRepository extends DriveDomainRepository<
  ConceptRecord,
  ConceptRaw,
  ConceptRawValues
> {
  override domain = 'CONCEPTS';
  override api = inject(DOMAIN_API);
  override mapper = inject(ConceptDriveMapper);

  override async updateDomainItem(record: ConceptRecord): Promise<ConceptRecord> {
    const raw = this.mapper.toRaw(record);

    await this.api.updateDomainItem(record.bookRow, record.bookId, this.domain, { ...raw });

    return this.mapper.toRecord({ ...raw, syncStatus: 'synced' });
  }
}
