import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { GlossaryDriveMapper } from '../model/glossary-drive.mapper';
import { GlossaryRaw, GlossaryRawValues, GlossaryRecord } from '../model/glossary-model';

@Injectable({ providedIn: 'root' })
export class GlossaryDriveRepository extends DriveDomainRepository<
  GlossaryRecord,
  GlossaryRaw,
  GlossaryRawValues
> {
  override domain = 'GLOSARY';
  override api = inject(DOMAIN_API);
  override mapper = inject(GlossaryDriveMapper);
}
