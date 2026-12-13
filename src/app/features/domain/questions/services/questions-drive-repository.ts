import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { QuestionDriveMapper } from '../model/questions-drive.mapper';
import { QuestionRaw, QuestionRawValues, QuestionRecord } from '../model/questions-model';

@Injectable({ providedIn: 'root' })
export class QuestionDriveRepository extends DriveDomainRepository<
  QuestionRecord,
  QuestionRaw,
  QuestionRawValues
> {
  override domain = 'QUESTIONS';
  override api = inject(DOMAIN_API);
  override mapper = inject(QuestionDriveMapper);
}
