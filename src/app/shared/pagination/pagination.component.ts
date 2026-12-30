import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

let nextId = 0;

@Component({
  selector: 'app-pagination',
  imports: [TranslocoPipe],
  template: `
    <nav [attr.aria-label]="label() || ('BACKEND_ACCESS.PAGINATION' | transloco)">
      <label [for]="sizeId">{{ 'BACKEND_ACCESS.PAGE_SIZE' | transloco }}</label>
      <select [id]="sizeId" [disabled]="disabled()" (change)="changePageSize($event)">
        @for (size of pageSizeOptions(); track size) {
          <option [value]="size" [selected]="size === pageSize()">{{ size }}</option>
        }
      </select>
      <button type="button" class="previous" [disabled]="disabled() || currentPage() <= 1"
        (click)="pageChange.emit(previousPage())">
        {{ 'BACKEND_ACCESS.PREVIOUS' | transloco }}
      </button>
      <span aria-live="polite">
        {{ 'BACKEND_ACCESS.PAGE' | transloco: { page: currentPage(), total: pageCount() } }} —
        {{ 'BACKEND_ACCESS.TOTAL_ITEMS' | transloco: { count: totalItems() } }}
      </span>
      <button type="button" class="next" [disabled]="disabled() || currentPage() >= totalPages()"
        (click)="pageChange.emit(currentPage() + 1)">
        {{ 'BACKEND_ACCESS.NEXT' | transloco }}
      </button>
    </nav>
  `,
  styles: `
    :host { display: block; }
    nav { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; margin: 1rem 0; }
    select, button { font: inherit; padding: .5rem .75rem; border: 1px solid var(--border, #869497); border-radius: .25rem; }
    button { cursor: pointer; }
    button:disabled { cursor: not-allowed; }
  `,
})
export class PaginationComponent {
  readonly currentPage = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly totalItems = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly pageSizeOptions = input<readonly number[]>([10, 25, 50, 100, 200]);
  readonly disabled = input(false);
  readonly label = input('');
  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  readonly sizeId = `pagination-size-${nextId++}`;
  readonly pageCount = computed(() => Math.max(this.totalPages(), 1));
  // An out-of-range page goes back to the last page that has results.
  readonly previousPage = computed(() => Math.min(this.currentPage() - 1, this.pageCount()));

  changePageSize(event: Event): void {
    this.pageSizeChange.emit(Number((event.target as HTMLSelectElement).value));
  }
}
