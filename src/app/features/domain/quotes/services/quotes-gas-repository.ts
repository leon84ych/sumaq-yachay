import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { GASDomainRepositoryAbstract } from '../../../../core/infrastructure/gas/gas-domain-repository-abstract';
import { QuoteGASMapper } from '../model/quotes-gas.mapper';
import { QuoteRaw, QuoteRawValues, QuoteRecord } from '../model/quotes-model';

@Injectable({
  providedIn: 'root',
})
export class QuoteGASRepository extends GASDomainRepositoryAbstract<
  QuoteRecord,
  QuoteRaw,
  QuoteRawValues
> {
  override domain = 'QUOTES';
  override api = inject(DOMAIN_API);
  override mapper = inject(QuoteGASMapper);
}
