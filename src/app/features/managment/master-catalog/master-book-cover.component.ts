import { Component, computed, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-master-book-cover',
  imports: [TranslocoPipe],
  template: `
    @if (visibleUrl(); as src) {
      <img
        [src]="src"
        [alt]="'MASTER.COVER_ALT' | transloco: { title: title() }"
        width="80"
        height="120"
        loading="lazy"
        (error)="failedUrl.set(src)"
      />
    } @else {
      <span class="placeholder">{{ 'MASTER.NO_COVER' | transloco }}</span>
    }
  `,
  styles: `
    :host {
      display: block;
      flex: 0 0 80px;
    }
    img,
    .placeholder {
      display: block;
      width: 80px;
      height: 120px;
      object-fit: cover;
      border-radius: 0.25rem;
    }
    .placeholder {
      box-sizing: border-box;
      display: grid;
      place-items: center;
      padding: 0.25rem;
      text-align: center;
      font-size: 0.75rem;
      border: 1px dashed var(--border, #869497);
    }
  `,
})
export class MasterBookCoverComponent {
  readonly url = input<string>();
  readonly title = input.required<string>();
  readonly failedUrl = signal('');
  readonly visibleUrl = computed(() => (this.url() === this.failedUrl() ? '' : this.url()));
}
