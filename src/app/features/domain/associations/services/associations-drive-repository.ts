import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { AssociationDriveMapper } from '../model/associations-drive.mapper';
import {
  AssociationRaw,
  AssociationRawValues,
  AssociationRecord,
} from '../model/associations-model';

@Injectable({ providedIn: 'root' })
export class AssociationDriveRepository extends DriveDomainRepository<
  AssociationRecord,
  AssociationRaw,
  AssociationRawValues
> {
  override domain = 'ASSOCIATIONS';
  override api = inject(DOMAIN_API);
  override mapper = inject(AssociationDriveMapper);
}
