import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  signal,
  ViewChild,
} from '@angular/core';
import { input, output } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { GlobalMessageService } from '../../../../core/services/global-message.service';

@Component({
  selector: 'app-domain-entry-form-overlay',
  standalone: true,
  imports: [TranslocoPipe],
  templateUrl: './domain-entry-form-overlay.component.html',
  styleUrl: './domain-entry-form-overlay.component.css',
})
export class DomainEntryFormOverlayComponent implements OnDestroy {
  readonly ariaLabel = input.required<string>();
  readonly closeRequested = output<void>();
  readonly isExpanded = signal(false);

  @ViewChild('dialog') private dialog?: ElementRef<HTMLDialogElement>;

  private readonly globalMessage = inject(GlobalMessageService).message;
  // The app banner sits behind a modal dialog, so errors are repeated inside it.
  readonly errorText = computed(() => {
    const message = this.globalMessage();
    return message?.type === 'error' ? message.text : null;
  });

  private readonly document = inject(DOCUMENT);
  private readonly transloco = inject(TranslocoService);
  private readonly scrollY = this.document.defaultView?.scrollY ?? 0;
  private readonly previousFocus = this.document.activeElement as HTMLElement | null;
  private initialFormState = '';
  private captureClickListener?: (event: MouseEvent) => void;

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog?.nativeElement;
      if (!dialog || dialog.open) {
        return;
      }

      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
      this.initialFormState = this.formState();
      this.captureClickListener = (event) => this.handleCancelButton(event);
      dialog.addEventListener('click', this.captureClickListener, true);
      dialog
        .querySelector<HTMLElement>(
          '.add-entry-form input:not([type="hidden"]), .add-entry-form select, .add-entry-form textarea, .add-entry-form button',
        )
        ?.focus({ preventScroll: true });
    });
  }

  toggleExpanded(): void {
    this.isExpanded.update((expanded) => !expanded);
  }

  requestClose(event?: Event): void {
    event?.preventDefault();
    if (
      !this.isDirty() ||
      window.confirm(this.transloco.translate('DOMAINS.FORM.UNSAVED_CHANGES'))
    ) {
      this.closeRequested.emit();
    }
  }

  closeOnBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog?.nativeElement) {
      this.requestClose(event);
    }
  }

  private handleCancelButton(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const cancel = target.closest('.btn-cancel, .cancel');
    if (!cancel || !this.dialog?.nativeElement.contains(cancel)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.requestClose();
  }

  private isDirty(): boolean {
    return this.initialFormState !== '' && this.initialFormState !== this.formState();
  }

  private formState(): string {
    const fields =
      this.dialog?.nativeElement.querySelectorAll<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >('input, textarea, select') ?? [];
    return JSON.stringify(
      [...fields].map((field) => {
        if (
          field instanceof HTMLInputElement &&
          (field.type === 'checkbox' || field.type === 'radio')
        ) {
          return `${field.type}:${field.name}:${field.checked ? field.value : ''}`;
        }
        return `${field.name || field.id}:${field.value}`;
      }),
    );
  }

  ngOnDestroy(): void {
    if (this.captureClickListener) {
      this.dialog?.nativeElement.removeEventListener('click', this.captureClickListener, true);
    }
    const view = this.document.defaultView;
    if (!view) {
      return;
    }

    view.requestAnimationFrame(() => {
      view.scrollTo(0, this.scrollY);
      if (this.previousFocus?.isConnected) {
        this.previousFocus.focus({ preventScroll: true });
      }
    });
  }
}
