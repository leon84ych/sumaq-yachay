import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TagPickerComponent } from '../../../../../shared/tag-picker/tag-picker.component';
import { DomainEntryFormOverlayComponent } from '../../../shared/domain-entry-form-overlay/domain-entry-form-overlay.component';
import type { NotesComponent } from '../../notes/notes.component';

type NotesEntryFormState = Pick<
  NotesComponent,
  | 'bookId'
  | 'bookRow'
  | 'editingId'
  | 'newTitle'
  | 'newType'
  | 'customType'
  | 'newText'
  | 'newPage'
  | 'newColor'
  | 'newTags'
  | 'noteTypes'
  | 'submitted'
  | 'isSaving'
  | 'maxTextLength'
  | 'charactersRemaining'
  | 'titleSuggestions'
  | 'showColorPicker'
  | 'resolvedType'
  | 'isDefaultType'
  | 'invalidTagsDetected'
  | 'permissionService'
  | 'role'
>;

@Component({
  selector: 'app-notes-entry-form',
  imports: [FormsModule, TranslocoPipe, TagPickerComponent, DomainEntryFormOverlayComponent],
  templateUrl: './notes-entry-form.component.html',
  styleUrl: './notes-entry-form.component.css',
})
export class NotesEntryFormComponent {
  readonly form = input.required<NotesEntryFormState>();
  readonly saveRequested = output<void>();
  readonly closeRequested = output<void>();
}