import { DOCUMENT } from '@angular/common';
import {
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { BeAuthApiService } from '../../../../core/infrastructure/be-api/be-auth-api.service';
import { backendFieldErrors } from '../../../../core/infrastructure/be-api/be-feature-error';
import { adminErrorKey, adminServerMessage } from '../admin-error';
import { AdminAccount, AdminProfilesApiService } from '../admin-profiles-api.service';

type ConfirmationAction = 'role' | 'ban' | 'deactivate';
interface Confirmation {
  action: ConfirmationAction;
  account: AdminAccount;
}

@Component({
  selector: 'app-admin-profile-view',
  imports: [ReactiveFormsModule, TranslocoPipe],
  templateUrl: './admin-profile-view.component.html',
  styleUrl: '../../master-catalog/backend-features.css',
})
export class AdminProfileViewComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminProfilesApiService);
  private readonly auth = inject(BeAuthApiService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private trigger: HTMLElement | null = null;
  private destroyed = false;
  private requestVersion = 0;

  readonly userId = input.required<string>();
  readonly editRequested = output<string>();
  readonly closed = output<void>();
  readonly changed = output<void>();

  readonly account = signal<AdminAccount | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly serverMessage = signal('');
  readonly message = signal('');
  readonly fieldErrors = signal<{ field: string; message: string }[]>([]);
  readonly confirmation = signal<Confirmation | null>(null);
  readonly subscriptionDate = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(/^\d{4}-\d{2}-\d{2}$/)],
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

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.requestVersion++;
  }

  canModerate(account: AdminAccount | null = this.account()): boolean {
    const session = this.auth.session();
    return (
      !!account &&
      !!session &&
      session.role === 'ADMIN' &&
      account.id !== session.id &&
      account.role !== 'ADMIN'
    );
  }

  serverFieldError(name: string): string {
    return this.fieldErrors().find((fieldError) => fieldError.field === name)?.message ?? '';
  }

  async load(): Promise<boolean> {
    const version = ++this.requestVersion;
    this.loading.set(true);
    this.error.set('');
    this.serverMessage.set('');
    this.fieldErrors.set([]);
    try {
      const account = await this.api.get(this.userId());
      if (!this.destroyed && version === this.requestVersion) {
        this.account.set(account);
        this.subscriptionDate.setValue(account.subscriptionExpiresOn ?? '');
        return true;
      }
      return false;
    } catch (error) {
      if (!this.destroyed && version === this.requestVersion) {
        this.account.set(null);
        this.error.set(adminErrorKey(error));
      }
      return false;
    } finally {
      if (!this.destroyed && version === this.requestVersion) this.loading.set(false);
    }
  }

  requestConfirmation(action: ConfirmationAction): void {
    const account = this.account();
    if (!account || this.busy()) return;
    if (action !== 'role' && !this.canModerate(account)) return;
    if (action === 'role' && !this.canModerate(account)) return;
    if (action === 'deactivate' && account.deleted) return;
    const active = this.document.activeElement;
    this.trigger = active instanceof HTMLElement ? active : null;
    this.error.set('');
    this.serverMessage.set('');
    this.message.set('');
    this.confirmation.set({ action, account });
  }

  cancelConfirmation(event?: Event): void {
    event?.preventDefault();
    if (!this.busy()) this.closeConfirmation();
  }

  async confirm(): Promise<void> {
    const pending = this.confirmation();
    if (!pending || this.busy() || !this.canModerate(pending.account)) return;
    this.busy.set(true);
    this.error.set('');
    this.fieldErrors.set([]);
    try {
      if (pending.action === 'role') {
        await this.api.setLibrarian(pending.account.id, pending.account.role !== 'LIBRARIAN');
      } else if (pending.action === 'ban') {
        await this.api.setBanned(pending.account.id, !pending.account.banned);
      } else {
        await this.api.deactivate(pending.account.id);
      }
      this.closeConfirmation();
      const refreshed = await this.load();
      this.changed.emit();
      if (refreshed) {
        this.message.set(
          pending.action === 'role'
            ? pending.account.role === 'LIBRARIAN'
              ? 'ADMIN.ROLE_REVOKED'
              : 'ADMIN.ROLE_GRANTED'
            : pending.action === 'ban'
              ? pending.account.banned
                ? 'ADMIN.ACCOUNT_UNBANNED'
                : 'ADMIN.ACCOUNT_BANNED'
              : 'ADMIN.ACCOUNT_DEACTIVATED',
        );
      }
    } catch (error) {
      this.fieldErrors.set(backendFieldErrors(error));
      this.error.set(adminErrorKey(error));
      this.serverMessage.set(adminServerMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async saveSubscription(): Promise<void> {
    const account = this.account();
    if (!account || this.busy()) return;
    this.subscriptionDate.markAsTouched();
    if (this.subscriptionDate.invalid) return;
    this.busy.set(true);
    this.error.set('');
    this.serverMessage.set('');
    this.fieldErrors.set([]);
    try {
      await this.api.setSubscription(account.id, this.subscriptionDate.value);
      const refreshed = await this.load();
      this.changed.emit();
      if (refreshed) this.message.set('ADMIN.SUBSCRIPTION_SAVED');
    } catch (error) {
      this.fieldErrors.set(backendFieldErrors(error));
      this.error.set(adminErrorKey(error));
      this.serverMessage.set(adminServerMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async clearSubscription(): Promise<void> {
    const account = this.account();
    if (!account || this.busy() || !account.subscriptionExpiresOn) return;
    this.busy.set(true);
    this.error.set('');
    this.serverMessage.set('');
    this.fieldErrors.set([]);
    try {
      await this.api.clearSubscription(account.id);
      this.subscriptionDate.setValue('');
      const refreshed = await this.load();
      this.changed.emit();
      if (refreshed) this.message.set('ADMIN.SUBSCRIPTION_CLEARED');
    } catch (error) {
      this.fieldErrors.set(backendFieldErrors(error));
      this.error.set(adminErrorKey(error));
      this.serverMessage.set(adminServerMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  private closeConfirmation(): void {
    this.confirmation.set(null);
    const trigger = this.trigger;
    afterNextRender(
      () => (trigger?.isConnected ? trigger.focus() : this.heading().nativeElement.focus()),
      { injector: this.injector },
    );
  }
}
