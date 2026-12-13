import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { QuoteDriveMapper } from '../model/quotes-drive.mapper';
import { QuoteRaw, QuoteRawValues, QuoteRecord } from '../model/quotes-model';

@Injectable({
  providedIn: 'root',
})
export class QuoteDriveRepository extends DriveDomainRepository<
  QuoteRecord,
  QuoteRaw,
  QuoteRawValues
> {
  override domain = 'QUOTES';
  override api = inject(DOMAIN_API);
  override mapper = inject(QuoteDriveMapper);
}
