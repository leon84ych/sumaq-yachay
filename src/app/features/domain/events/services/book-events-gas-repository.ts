import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { GASDomainRepositoryAbstract } from '../../../../core/infrastructure/gas/gas-domain-repository-abstract';
import { BookEventGASMapper } from '../model/book-events-gas.mapper';
import {
  BookEventRaw,
  BookEventRawValues,
  EventRecord,
} from '../model/event-model';

@Injectable({ providedIn: 'root' })
export class BookEventGASRepository extends GASDomainRepositoryAbstract<
  EventRecord,
  BookEventRaw,
  BookEventRawValues
> {
  override domain = 'BOOK_EVENTS';
  override api = inject(DOMAIN_API);
  override mapper = inject(BookEventGASMapper);
}
