import { Component, computed, effect, input, output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { normalizeIsbn, parseIsbn } from '../../../../shared/book-lookup/isbn';
import { ThemaSelectorComponent } from '../../../../shared/thema/thema-selector.component';
import {
  ADVANCED_FILTERS,
  MASTER_FILTERS,
  MasterBookFilters,
  MasterFilterKey,
  NUMERIC_FILTERS,
  PRIMARY_FILTERS,
  REVIEWER_FILTERS,
} from '../master-catalog-query';
import { MasterBookFieldError } from '../master-catalog.models';

// Stored ISBNs are ISBN-13, so a complete ISBN-10 has to be converted to match.
function isbnFilter(value: string): string {
  const parsed = parseIsbn(value);
  if (parsed?.kind !== 'isbn10') return normalizeIsbn(value);
  const stem = `978${parsed.value.slice(0, 9)}`;
  const sum = [...stem].reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
  return `${stem}${(10 - (sum % 10)) % 10}`;
}

@Component({
  selector: 'app-master-book-search',
  imports: [ReactiveFormsModule, TranslocoPipe, ThemaSelectorComponent],
  templateUrl: './master-book-search.component.html',
  styleUrl: '../backend-features.css',
})
export class MasterBookSearchComponent {
  readonly filters = input.required<MasterBookFilters>();
  readonly canReview = input.required<boolean>();
  readonly fieldErrors = input<MasterBookFieldError[]>([]);
  readonly loading = input(false);
  readonly filtersChange = output<MasterBookFilters>();

  readonly form = new FormGroup(
    Object.fromEntries(
      MASTER_FILTERS.map((key) => [key, new FormControl('', { nonNullable: true })]),
    ) as Record<MasterFilterKey, FormControl<string>>,
  );
  readonly primary = PRIMARY_FILTERS;
  readonly others = computed(() => {
    const keys: MasterFilterKey[] = [
      ...ADVANCED_FILTERS.filter((key) => key !== 'subject'),
      ...(this.canReview() ? REVIEWER_FILTERS.filter((key) => key !== 'approved') : []),
    ];
    return keys;
  });
  private lastFilters = '';

  constructor() {
    effect(() => {
      const filters = this.filters();
      const serialized = this.serialize(filters);
      // Paging must not overwrite what has been typed but not yet searched.
      if (serialized === this.lastFilters) return;
      this.lastFilters = serialized;
      this.form.reset(filters);
    });
  }

  invalidNumber(key: MasterFilterKey): boolean {
    const value = this.form.controls[key].value.trim();
    return NUMERIC_FILTERS.includes(key) && !!value && !/^\d{1,9}$/.test(value);
  }

  serverError(key: string): string {
    return this.fieldErrors().find((error) => error.field === key)?.message ?? '';
  }

  setSubject(codes: string[]): void {
    this.form.controls.subject.setValue(codes[0] ?? '');
  }

  search(): void {
    const filters: MasterBookFilters = {};
    for (const key of MASTER_FILTERS) {
      const raw = this.form.controls[key].value.trim();
      const value = key === 'isbn' ? isbnFilter(raw) : raw;
      if (value && !this.invalidNumber(key)) filters[key] = value;
    }
    this.lastFilters = this.serialize(filters);
    this.filtersChange.emit(filters);
  }

  reset(): void {
    this.form.reset();
    this.search();
  }

  private serialize(filters: MasterBookFilters): string {
    return JSON.stringify(MASTER_FILTERS.map((key) => filters[key] ?? ''));
  }
}
