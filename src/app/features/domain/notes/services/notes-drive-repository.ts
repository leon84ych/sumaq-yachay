import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { NoteDriveMapper } from '../model/notes-drive.mapper';
import { NoteRaw, NoteRawValues, NoteRecord } from '../model/notes-model';

@Injectable({ providedIn: 'root' })
export class NoteDriveRepository extends DriveDomainRepository<
  NoteRecord,
  NoteRaw,
  NoteRawValues
> {
  override domain = 'NOTES';
  override api = inject(DOMAIN_API);
  override mapper = inject(NoteDriveMapper);
}