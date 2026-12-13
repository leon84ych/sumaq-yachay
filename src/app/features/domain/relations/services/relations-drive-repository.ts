import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { RelationDriveMapper } from '../model/relations-drive.mapper';
import { RelationRaw, RelationRawValues, RelationRecord } from '../model/relations-model';

@Injectable({ providedIn: 'root' })
export class RelationDriveRepository extends DriveDomainRepository<
  RelationRecord,
  RelationRaw,
  RelationRawValues
> {
  override domain = 'RELATIONS';
  override api = inject(DOMAIN_API);
  override mapper = inject(RelationDriveMapper);
}
