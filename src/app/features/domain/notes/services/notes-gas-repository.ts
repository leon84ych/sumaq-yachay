import { inject, Injectable } from '@angular/core';
import { GASDomainAPI } from '../../../../core/infrastructure/gas/gas-domain-api.service';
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
  override api = inject(GASDomainAPI<NoteRaw, NoteRawValues>);
  override mapper = inject(NoteGASMapper);
}