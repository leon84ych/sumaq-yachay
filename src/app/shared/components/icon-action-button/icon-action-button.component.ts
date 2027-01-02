import { Component, input, output } from '@angular/core';

export type IconAction = 'view' | 'edit' | 'delete' | 'copy';

@Component({
  selector: 'app-icon-action-button',
  templateUrl: './icon-action-button.component.html',
  styleUrl: './icon-action-button.component.css',
})
export class IconActionButtonComponent {
  readonly icon = input.required<IconAction>();
  readonly ariaLabel = input.required<string>();
  readonly disabled = input(false);
  readonly triggered = output<void>();
}
