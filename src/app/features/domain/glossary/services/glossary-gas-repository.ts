import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { GASDomainRepositoryAbstract } from '../../../../core/infrastructure/gas/gas-domain-repository-abstract';
import { GlossaryGASMapper } from '../model/glossary-gas.mapper';
import { GlossaryRaw, GlossaryRawValues, GlossaryRecord } from '../model/glossary-model';

@Injectable({ providedIn: 'root' })
export class GlossaryGASRepository extends GASDomainRepositoryAbstract<
  GlossaryRecord,
  GlossaryRaw,
  GlossaryRawValues
> {
  override domain = 'GLOSARY';
  override api = inject(DOMAIN_API);
  override mapper = inject(GlossaryGASMapper);
}
