import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TagPickerComponent } from '../../../../../shared/tag-picker/tag-picker.component';
import { DomainEntryFormOverlayComponent } from '../../../shared/domain-entry-form-overlay/domain-entry-form-overlay.component';
import { PageInputComponent } from '../../../shared/page-input/page-input.component';
import type { CharactersComponent } from '../../characters/characters.component';

@Component({
  selector: 'app-character-entry-form',
  imports: [FormsModule, TranslocoPipe, TagPickerComponent, DomainEntryFormOverlayComponent, PageInputComponent],
  templateUrl: './character-entry-form.component.html',
})
export class CharacterEntryFormComponent {
  readonly form = input.required<CharactersComponent>();
}
