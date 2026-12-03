import { Component, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PermissionService } from '../../../../../core/services/permission/permission.service';
import { StudyTagDirective } from '../../../../../shared/directives/study-tag.directive';
import { DomainEntryFooterComponent } from '../../../shared/domain-entry-footer/domain-entry-footer.component';
import { DomainEntryHeaderComponent } from '../../../shared/domain-entry-header/domain-entry-header.component';
import { DomainSyncControlsComponent } from '../../../shared/domain-sync-controls/domain-sync-controls.component';
import { NOTE_TYPES, NoteRecord } from '../../model/notes-model';

@Component({
  selector: 'app-notes-entry-card',
  imports: [TranslocoPipe, StudyTagDirective, DomainEntryHeaderComponent, DomainEntryFooterComponent, DomainSyncControlsComponent],
  templateUrl: './notes-entry-card.component.html',
  styleUrl: './notes-entry-card.component.css',
})
export class NotesEntryCardComponent {
  readonly row = input.required<NoteRecord>();
  readonly bookName = input('');
  readonly bookAuthor = input('');
  readonly canRetry = input(false);
  readonly pendingDeletion = input(false);
  readonly retryRequested = output<NoteRecord>();
  readonly deleteRequested = output<NoteRecord>();
  readonly editRequested = output<NoteRecord>();
  readonly permissionService = inject(PermissionService);
  readonly role = this.permissionService.role;

  isDefaultType(type: string): boolean {
    return NOTE_TYPES.some((defaultType) => defaultType === type);
  }
}