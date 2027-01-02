import { DatePipe, DOCUMENT } from '@angular/common';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { MasterBookCoverComponent } from '../master-book-cover.component';
import { MasterBook } from '../master-catalog.models';

@Component({
  selector: 'app-master-book-view',
  imports: [DatePipe, TranslocoPipe, MasterBookCoverComponent],
  templateUrl: './master-book-view.component.html',
  styleUrl: '../backend-features.css',
})
export class MasterBookViewComponent {
  readonly book = input.required<MasterBook>();
  readonly canReview = input.required<boolean>();
  readonly canRemoveApproval = input.required<boolean>();
  readonly copying = input.required<boolean>();
  readonly busy = input.required<boolean>();
  readonly closed = output<void>();
  readonly copy = output<MasterBook>();
  readonly edit = output<MasterBook>();
  readonly approve = output<MasterBook>();
  readonly removeApproval = output<MasterBook>();

  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private trigger: HTMLElement | null = null;
  readonly confirming = signal(false);

  readonly fields = computed(() => {
    const book = this.book();
    const list = (values?: string[]) => values?.join(', ');
    return Object.entries({
      isbn: book.isbn,
      subtitle: book.subtitle,
      author: book.author,
      publisher: book.publisher,
      language: book.language,
      language2: book.language2,
      year: book.year,
      firstPublishedYear: book.firstPublishedYear,
      country: book.country,
      pages: book.pages || undefined,
      mainSubject: book.thema?.mainSubject,
      additionalSubjects: list(book.thema?.additionalSubjects),
      qualifiers: list(book.thema?.qualifiers),
      rawCategories: list(book.rawCategories),
      workKey: book.workKey,
      coverUrl: book.coverUrl,
      id: book.id,
    }).map(([key, value]) => ({ key, value: value || '—' }));
  });

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus());
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog || dialog.open) return;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  requestRemoval(): void {
    const active = this.document.activeElement;
    this.trigger = active instanceof HTMLElement ? active : null;
    this.confirming.set(true);
  }

  cancelRemoval(event?: Event): void {
    event?.preventDefault();
    this.closeDialog();
  }

  confirmRemoval(): void {
    this.closeDialog();
    this.removeApproval.emit(this.book());
  }

  private closeDialog(): void {
    this.confirming.set(false);
    const trigger = this.trigger;
    afterNextRender(() => (trigger?.isConnected ? trigger : this.heading().nativeElement).focus(), {
      injector: this.injector,
    });
  }
}
