import {
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ThemaCode, ThemaService } from './thema.service';

@Component({
  selector: 'app-thema-selector',
  imports: [TranslocoPipe],
  templateUrl: './thema-selector.component.html',
  styleUrl: './thema-selector.component.css',
})
export class ThemaSelectorComponent {
  readonly inputId = input.required<string>();
  readonly type = input.required<'subject' | 'qualifier'>();
  readonly value = input<string[]>([]);
  readonly multiple = input(true);
  readonly required = input(false);
  readonly invalid = input(false);
  readonly excludedCodes = input<string[]>([]);
  readonly valueChange = output<string[]>();
  readonly query = signal('');
  readonly open = signal(false);
  readonly activeIndex = signal(-1);
  readonly themaService = inject(ThemaService);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly filtered = computed(() => {
    const selected = new Set(this.value());
    const excluded = new Set(this.excludedCodes());
    return this.themaService
      .search(this.query(), this.type())
      .filter((code) => !selected.has(code.code) && !excluded.has(code.code));
  });

  onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.open.set(true);
    this.activeIndex.set(-1);
  }

  onFocus(): void {
    this.open.set(true);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const count = this.filtered().length;
      if (!count) return;
      this.open.set(true);
      const next =
        event.key === 'ArrowDown'
          ? this.activeIndex() + 1
          : this.activeIndex() < 0
            ? count - 1
            : this.activeIndex() - 1;
      this.activeIndex.set((next + count) % count);
    } else if (event.key === 'Enter' && this.open() && this.activeIndex() >= 0) {
      event.preventDefault();
      this.select(this.filtered()[this.activeIndex()]);
    } else if (event.key === 'Escape') {
      this.open.set(false);
    }
  }

  select(code: ThemaCode): void {
    this.valueChange.emit(this.multiple() ? [...this.value(), code.code] : [code.code]);
    this.query.set('');
    this.open.set(false);
  }

  remove(code: string): void {
    this.valueChange.emit(this.value().filter((value) => value !== code));
  }

  displayPath(code: string): string {
    return this.themaService
      .path(code)
      .map((item) => item.description)
      .join(' › ');
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (event.target instanceof Node && !this.host.nativeElement.contains(event.target)) {
      this.open.set(false);
    }
  }
}
