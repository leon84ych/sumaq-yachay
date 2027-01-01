import { Component, computed, input, model } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { parsePageRange } from './page-range';

/** Optional page field shared by the domain entry forms; disable Save while `invalid()`. */
@Component({
  selector: 'app-page-input',
  imports: [TranslocoPipe],
  host: { class: 'form-group' },
  template: `
    <label [for]="inputId()">{{ 'DOMAINS.PAGE' | transloco }}</label>
    <input
      type="text"
      [id]="inputId()"
      [value]="value()"
      [placeholder]="'DOMAINS.PAGE_PLACEHOLDER' | transloco"
      [attr.aria-invalid]="invalid()"
      [attr.aria-describedby]="invalid() ? inputId() + '-error' : null"
      (input)="value.set($event.target.value)"
    />
    @if (invalid()) {
      <span class="field-error" role="alert" [id]="inputId() + '-error'">
        {{ 'DOMAINS.PAGE_INVALID' | transloco }}
      </span>
    }
  `,
})
export class PageInputComponent {
  readonly inputId = input.required<string>();
  readonly value = model('');
  readonly invalid = computed(() => !!this.value().trim() && !parsePageRange(this.value()));
}
