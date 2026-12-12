import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { GASDomainRepositoryAbstract } from '../../../../core/infrastructure/gas/gas-domain-repository-abstract';
import { CharacterGASMapper } from '../model/characters-gas.mapper';
import { CharacterRaw, CharacterRawValues, CharacterRecord } from '../model/characters-model';

@Injectable({ providedIn: 'root' })
export class CharacterGASRepository extends GASDomainRepositoryAbstract<
  CharacterRecord,
  CharacterRaw,
  CharacterRawValues
> {
  override domain = 'CHARACTER';
  override api = inject(DOMAIN_API);
  override mapper = inject(CharacterGASMapper);
}
