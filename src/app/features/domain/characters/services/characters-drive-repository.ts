import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { CharacterDriveMapper } from '../model/characters-drive.mapper';
import { CharacterRaw, CharacterRawValues, CharacterRecord } from '../model/characters-model';

@Injectable({ providedIn: 'root' })
export class CharacterDriveRepository extends DriveDomainRepository<
  CharacterRecord,
  CharacterRaw,
  CharacterRawValues
> {
  override domain = 'CHARACTER';
  override api = inject(DOMAIN_API);
  override mapper = inject(CharacterDriveMapper);
}
