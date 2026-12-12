import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { GASDomainRepositoryAbstract } from '../../../../core/infrastructure/gas/gas-domain-repository-abstract';
import { PassageGASMapper } from '../model/passages-gas.mapper';
import { PassageRaw, PassageRawValues, PassageRecord } from '../model/passages-model';

@Injectable({
  providedIn: 'root',
})
export class PassageGASRepository extends GASDomainRepositoryAbstract<
  PassageRecord,
  PassageRaw,
  PassageRawValues
> {
  override domain = 'PASSAGES';
  override api = inject(DOMAIN_API);
  override mapper = inject(PassageGASMapper);
}
