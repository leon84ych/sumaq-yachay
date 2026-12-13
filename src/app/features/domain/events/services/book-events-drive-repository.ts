import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { DriveDomainRepository } from '../../../../core/infrastructure/google-drive/drive-domain-repository';
import { BookEventDriveMapper } from '../model/book-events-drive.mapper';
import {
  BookEventRaw,
  BookEventRawValues,
  EventRecord,
} from '../model/event-model';

@Injectable({ providedIn: 'root' })
export class BookEventDriveRepository extends DriveDomainRepository<
  EventRecord,
  BookEventRaw,
  BookEventRawValues
> {
  override domain = 'BOOK_EVENTS';
  override api = inject(DOMAIN_API);
  override mapper = inject(BookEventDriveMapper);
}
