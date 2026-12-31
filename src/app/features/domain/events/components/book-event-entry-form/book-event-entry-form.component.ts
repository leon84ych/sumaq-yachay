import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TagPickerComponent } from '../../../../../shared/tag-picker/tag-picker.component';
import { DomainEntryFormOverlayComponent } from '../../../shared/domain-entry-form-overlay/domain-entry-form-overlay.component';
import { PageInputComponent } from '../../../shared/page-input/page-input.component';
import type { BookEventsComponent } from '../../events/book-events.component';

@Component({
  selector: 'app-book-event-entry-form',
  imports: [FormsModule, TranslocoPipe, TagPickerComponent, DomainEntryFormOverlayComponent, PageInputComponent],
  templateUrl: './book-event-entry-form.component.html',
  styleUrl: './book-event-entry-form.component.css',
})
export class BookEventEntryFormComponent {
  readonly form = input.required<BookEventsComponent>();
}
