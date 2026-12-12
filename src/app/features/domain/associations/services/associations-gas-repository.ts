import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { GASDomainRepositoryAbstract } from '../../../../core/infrastructure/gas/gas-domain-repository-abstract';
import { AssociationGASMapper } from '../model/associations-gas.mapper';
import {
  AssociationRaw,
  AssociationRawValues,
  AssociationRecord,
} from '../model/associations-model';

@Injectable({ providedIn: 'root' })
export class AssociationGASRepository extends GASDomainRepositoryAbstract<
  AssociationRecord,
  AssociationRaw,
  AssociationRawValues
> {
  override domain = 'ASSOCIATIONS';
  override api = inject(DOMAIN_API);
  override mapper = inject(AssociationGASMapper);
}
