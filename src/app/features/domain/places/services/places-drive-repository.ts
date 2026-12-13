import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { PlaceDriveMapper } from '../model/places-drive.mapper';
import { PlaceRaw, PlaceRawValues, PlaceRecord } from '../model/places-model';

@Injectable({ providedIn: 'root' })
export class PlaceDriveRepository extends DriveDomainRepository<
  PlaceRecord,
  PlaceRaw,
  PlaceRawValues
> {
  override domain = 'PLACES';
  override api = inject(DOMAIN_API);
  override mapper = inject(PlaceDriveMapper);
}
