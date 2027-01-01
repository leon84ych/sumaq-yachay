import { Component, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TagPickerComponent } from '../../../../../shared/tag-picker/tag-picker.component';
import { DomainEntryFormOverlayComponent } from '../../../shared/domain-entry-form-overlay/domain-entry-form-overlay.component';
import { PageInputComponent } from '../../../shared/page-input/page-input.component';
import type { PassagesComponent } from '../../passages/passages.component';
import { MarkdownContentComponent } from '../../../../../shared/markdown/markdown-content.component';

@Component({
  selector: 'app-passage-form',
  imports: [
    FormsModule,
    TranslocoPipe,
    TagPickerComponent,
    DomainEntryFormOverlayComponent,
    PageInputComponent,
    MarkdownContentComponent,
  ],
  templateUrl: './passage-form.component.html',
  styleUrl: './passage-form.component.css',
})
export class PassageFormComponent {
  readonly form = input.required<PassagesComponent>();
  readonly preview = signal(false);
}
