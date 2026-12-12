import { inject, Injectable } from '@angular/core';
import { DOMAIN_API } from '../../../../core/infrastructure/persistence-api.port';
import { GASDomainRepositoryAbstract } from '../../../../core/infrastructure/gas/gas-domain-repository-abstract';
import { NoteGASMapper } from '../model/notes-gas.mapper';
import { NoteRaw, NoteRawValues, NoteRecord } from '../model/notes-model';

@Injectable({ providedIn: 'root' })
export class NoteGASRepository extends GASDomainRepositoryAbstract<
  NoteRecord,
  NoteRaw,
  NoteRawValues
> {
  override domain = 'NOTES';
  override api = inject(DOMAIN_API);
  override mapper = inject(NoteGASMapper);
}