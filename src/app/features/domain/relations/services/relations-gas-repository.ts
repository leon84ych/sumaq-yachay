import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { GASDomainRepositoryAbstract } from '../../../../core/infrastructure/gas/gas-domain-repository-abstract';
import { RelationGASMapper } from '../model/relations-gas.mapper';
import { RelationRaw, RelationRawValues, RelationRecord } from '../model/relations-model';

@Injectable({ providedIn: 'root' })
export class RelationGASRepository extends GASDomainRepositoryAbstract<
  RelationRecord,
  RelationRaw,
  RelationRawValues
> {
  override domain = 'RELATIONS';
  override api = inject(DOMAIN_API);
  override mapper = inject(RelationGASMapper);
}
