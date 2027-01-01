import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-domain-scroll-controls',
  imports: [TranslocoPipe],
  templateUrl: './domain-scroll-controls.component.html',
  styleUrl: './domain-scroll-controls.component.css',
})
export class DomainScrollControlsComponent {
  readonly canAdd = input(false);
  readonly addEntry = output<void>();
  /** Whether the page is tall enough to need the scroll arrows. */
  readonly visible = signal(false);
  private readonly document = inject(DOCUMENT);
  private readonly view = this.document.defaultView;
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const update = () => {
      const root = this.document.documentElement;
      const scrollable = root.scrollHeight - root.clientHeight > 160;
      this.visible.set(scrollable);
    };
    this.view?.addEventListener('resize', update);
    this.view?.addEventListener('scroll', update, { passive: true });
    this.view?.setTimeout(update, 0);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(this.document.body);
    this.destroyRef.onDestroy(() => {
      this.view?.removeEventListener('resize', update);
      this.view?.removeEventListener('scroll', update);
      observer?.disconnect();
    });
  }

  scrollToTop(): void {
    this.view?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  scrollToBottom(): void {
    this.view?.scrollTo({
      top: this.document.documentElement.scrollHeight,
      behavior: 'smooth',
    });
  }
}
