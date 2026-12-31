import { Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Modal popup that shows the projected entry card over a graph, chart or map. */
@Component({
  selector: 'app-graph-card-dialog',
  imports: [TranslocoPipe],
  template: `
    <dialog
      #dialog
      [attr.aria-label]="label()"
      (close)="closed.emit()"
      (keydown.escape)="close()"
      (pointerdown)="pressedTarget = $event.target"
      (click)="closeOnBackdrop($event)"
    >
      <button type="button" autofocus (click)="close()">
        {{ 'COMMON.CLOSE' | transloco }}
      </button>
      <ng-content />
    </dialog>
  `,
  styles: `
    dialog {
      width: min(36rem, calc(100% - 2rem));
      max-height: 85vh;
      margin: auto;
      overflow: auto;
      padding: 0.75rem;
      border: 1px solid var(--border);
      border-radius: 0.75rem;
      background: var(--surface);
      color: var(--text);
    }

    dialog::backdrop {
      background: rgb(0 0 0 / 60%);
    }

    button {
      display: block;
      min-height: 2.25rem;
      margin: 0 0 0.75rem auto;
      padding: 0.35rem 0.75rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
      color: var(--text);
      font: inherit;
      cursor: pointer;
    }

    button:focus-visible {
      outline: 3px solid var(--primary);
      outline-offset: 2px;
    }
  `,
})
export class GraphCardDialogComponent {
  readonly label = input.required<string>();
  readonly closed = output<void>();
  pressedTarget: EventTarget | null = null;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  close(): void {
    const dialog = this.dialog().nativeElement;
    // Closing natively returns focus to where it was before the popup opened.
    if (typeof dialog.close === 'function') dialog.close();
    else this.closed.emit();
  }

  closeOnBackdrop(event: MouseEvent): void {
    // The press must start on the backdrop too: the tap that opened the popup must not close it.
    const backdrop = this.dialog().nativeElement;
    if (event.target === backdrop && this.pressedTarget === backdrop) this.close();
  }
}
