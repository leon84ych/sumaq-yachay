import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { GASDomainRepositoryAbstract } from '../../../../core/infrastructure/gas/gas-domain-repository-abstract';
import { QuestionGASMapper } from '../model/questions-gas.mapper';
import { QuestionRaw, QuestionRawValues, QuestionRecord } from '../model/questions-model';

@Injectable({ providedIn: 'root' })
export class QuestionGASRepository extends GASDomainRepositoryAbstract<
  QuestionRecord,
  QuestionRaw,
  QuestionRawValues
> {
  override domain = 'QUESTIONS';
  override api = inject(DOMAIN_API);
  override mapper = inject(QuestionGASMapper);
}
