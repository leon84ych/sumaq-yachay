import { inject, Injectable } from '@angular/core';
import { GASDomainAPI } from '../../../../core/infrastructure/gas/gas-domain-api.service';
import { GASDomainRepositoryAbstract } from '../../../../core/infrastructure/gas/gas-domain-repository-abstract';
import { ConceptGASMapper } from '../model/concepts-gas.mapper';
import { ConceptRaw, ConceptRawValues, ConceptRecord } from '../model/concepts-model';

@Injectable({
  providedIn: 'root',
})
export class ConceptGASRepository extends GASDomainRepositoryAbstract<
  ConceptRecord,
  ConceptRaw,
  ConceptRawValues
> {
  override domain = 'CONCEPTS';
  override api = inject(GASDomainAPI<ConceptRaw, ConceptRawValues>);
  override mapper = inject(ConceptGASMapper);

  override async updateDomainItem(record: ConceptRecord): Promise<ConceptRecord> {
    const raw = this.mapper.toRaw(record);

    await this.api.updateDomainItem(record.bookRow, record.bookId, this.domain, { ...raw });

    return this.mapper.toRecord({ ...raw, syncStatus: 'synced' });
  }
}
