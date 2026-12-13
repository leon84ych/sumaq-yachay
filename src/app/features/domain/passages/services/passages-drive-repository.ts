import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { PassageDriveMapper } from '../model/passages-drive.mapper';
import { PassageRaw, PassageRawValues, PassageRecord } from '../model/passages-model';

@Injectable({
  providedIn: 'root',
})
export class PassageDriveRepository extends DriveDomainRepository<
  PassageRecord,
  PassageRaw,
  PassageRawValues
> {
  override domain = 'PASSAGES';
  override api = inject(DOMAIN_API);
  override mapper = inject(PassageDriveMapper);
}
