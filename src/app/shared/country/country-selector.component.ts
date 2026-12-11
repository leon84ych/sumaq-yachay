import { Component, computed, inject, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CountryOption, CountryService } from './country.service';

@Component({
  selector: 'app-country-selector',
  imports: [TranslocoPipe],
  template: `
    <div class="country-selector">
      <div class="country-field">
        <input #countryInput [id]="inputId()" type="text" role="combobox" autocomplete="off"
          [value]="querying() ? text() : countryService.label(value())"
          [placeholder]="placeholder()" [attr.aria-invalid]="invalid() ? 'true' : null"
          [attr.aria-expanded]="open()" [attr.aria-controls]="inputId() + '-options'"
          [attr.aria-activedescendant]="activeIndex() >= 0 ? inputId() + '-option-' + activeIndex() : null"
          aria-autocomplete="list" (focus)="showAll(countryInput)" (click)="reopen()"
          (input)="onInput($event)" (keydown)="onKeydown($event)" (blur)="onBlur()" />
        <button type="button" class="toggle"
          [attr.aria-label]="'COMMON.SHOW_COUNTRIES' | transloco"
          [attr.aria-expanded]="open()" [attr.aria-controls]="inputId() + '-options'"
          (mousedown)="$event.preventDefault()" (click)="toggle(countryInput)">
          <span aria-hidden="true"></span>
        </button>
      </div>
      @if (open() && filtered().length) {
        <div class="options" role="listbox" [id]="inputId() + '-options'">
          @for (country of filtered(); track country.code; let index = $index) {
            <button type="button" role="option" tabindex="-1"
              [id]="inputId() + '-option-' + index" [attr.aria-selected]="index === activeIndex()"
              (mousedown)="$event.preventDefault()" (click)="select(country)">
              {{ country.label }}
            </button>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .country-selector { position: relative; }
    .country-field { display: flex; border: 1px solid var(--border, #b6c1c4); border-radius: 4px; background: var(--background, #fff); }
    .country-field:focus-within { outline: 2px solid var(--border-focus, #377887); outline-offset: 1px; }
    input { min-width: 0; width: 100%; padding: 0.6rem 0.85rem; border: 0; outline: 0; background: transparent; color: var(--text, #222); font: inherit; }
    .toggle { flex: 0 0 2.5rem; border: 0; background: transparent; cursor: pointer; color: var(--text, #222); }
    .toggle span { display: inline-block; border: 5px solid transparent; border-top-color: currentColor; transform: translateY(3px); }
    .options { position: absolute; z-index: 20; top: calc(100% + 2px); width: 100%; max-height: 12rem; overflow-y: auto; border: 1px solid var(--border, #b6c1c4); border-radius: 4px; background: var(--surface, #fff); box-shadow: 0 4px 12px #0002; }
    .options button { display: block; width: 100%; padding: 0.5rem 0.85rem; border: 0; background: transparent; color: var(--text, #222); text-align: left; font: inherit; cursor: pointer; }
    .options button:hover, .options button[aria-selected='true'] { background: var(--primary-light, #e6f0f0); }
  `],
})
export class CountrySelectorComponent {
  readonly inputId = input.required<string>();
  readonly value = input('');
  readonly placeholder = input('');
  readonly invalid = input(false);
  readonly valueChange = output<string>();
  readonly blurred = output<void>();

  readonly open = signal(false);
  readonly activeIndex = signal(-1);
  readonly text = signal('');
  readonly querying = signal(false);
  readonly countryService = inject(CountryService);
  readonly filtered = computed(() => {
    const query = this.normalize(this.querying() ? this.text() : '');
    return this.countryService.options().filter((country) =>
      this.normalize(country.label).includes(query),
    );
  });

  showAll(inputElement?: HTMLInputElement): void {
    this.querying.set(false);
    this.text.set('');
    this.activeIndex.set(-1);
    this.open.set(true);
    if (inputElement) queueMicrotask(() => inputElement.select());
  }

  reopen(): void {
    if (!this.open()) this.showAll();
  }

  toggle(inputElement: HTMLInputElement): void {
    if (this.open()) {
      this.open.set(false);
    } else {
      this.showAll();
      inputElement.focus();
    }
  }

  onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.querying.set(true);
    this.text.set(value);
    this.valueChange.emit(this.countryService.normalize(value));
    this.activeIndex.set(-1);
    this.open.set(true);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.open.set(true);
      const count = this.filtered().length;
      if (count) {
        const next =
          event.key === 'ArrowDown'
            ? this.activeIndex() + 1
            : this.activeIndex() < 0
              ? count - 1
              : this.activeIndex() - 1;
        this.activeIndex.set((next + count) % count);
      }
    } else if (event.key === 'Enter' && this.open() && this.activeIndex() >= 0) {
      event.preventDefault();
      this.select(this.filtered()[this.activeIndex()]);
    } else if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      event.stopPropagation();
      this.open.set(false);
    }
  }

  onBlur(): void {
    this.open.set(false);
    this.querying.set(false);
    this.blurred.emit();
  }

  select(country: CountryOption): void {
    this.valueChange.emit(country.code);
    this.open.set(false);
    this.querying.set(false);
    this.activeIndex.set(-1);
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
}
