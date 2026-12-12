import { Component, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

export interface AddBookEvent {
  sheetUrl: string;
}

@Component({
  selector: 'app-add-book-modal',
  standalone: true,
  imports: [ReactiveFormsModule, TranslocoPipe],
  templateUrl: './add-book-modal.component.html',
  styleUrl: './add-book-modal.component.css',
})
export class AddBookModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly transloco = inject(TranslocoService);

  readonly isLoading = input(false);
  readonly error = input<string | null>(null);
  readonly close = output<void>();
  readonly add = output<AddBookEvent>();

  readonly form = this.fb.nonNullable.group({
    sheetUrl: [
      '',
      [
        Validators.required,
        Validators.pattern(
          /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/[A-Za-z0-9_-]+(?:\/.*)?$/,
        ),
      ],
    ],
  });

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.isLoading()) return;

    const formValue = this.form.getRawValue();
    this.add.emit({
      sheetUrl: formValue.sheetUrl.trim(),
    });
  }

  onBackdropClick(event: MouseEvent): void {
    if (this.isLoading()) return;
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.requestClose();
    }
  }

  requestClose(): void {
    if (this.isLoading()) return;
    if (
      this.form.dirty &&
      !window.confirm(this.transloco.translate('DOMAINS.FORM.UNSAVED_CHANGES'))
    )
      return;
    this.close.emit();
  }
}
