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
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { BeAuthApiService } from '../../../../core/infrastructure/be-api/be-auth-api.service';
import { IconActionButtonComponent } from '../../../../shared/components/icon-action-button/icon-action-button.component';
import { PaginationComponent } from '../../../../shared/pagination/pagination.component';
import { adminErrorKey, isStatus } from '../admin-error';
import {
  AdminAccount,
  AdminAccountPage,
  AdminAccountSearchFilters,
  AdminProfilesApiService,
} from '../admin-profiles-api.service';

@Component({
  selector: 'app-admin-profile-search',
  imports: [ReactiveFormsModule, TranslocoPipe, PaginationComponent, IconActionButtonComponent],
  templateUrl: './admin-profile-search.component.html',
  styleUrls: [
    '../../master-catalog/backend-features.css',
    '../../../../shared/styles/management-table.css',
    './admin-profile-search.component.css',
  ],
})
export class AdminProfileSearchComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminProfilesApiService);
  private readonly auth = inject(BeAuthApiService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('deactivationDialog');
  private requestVersion = 0;
  private trigger: HTMLElement | null = null;
  private appliedFilters: AdminAccountSearchFilters = {
    sortBy: 'createdAt',
    direction: 'ASC',
  };

  readonly viewRequested = output<string>();
  readonly updateRequested = output<string>();
  readonly accountPage = signal<AdminAccountPage | null>(null);
  readonly pageSize = signal(50);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly pendingDeactivation = signal<AdminAccount | null>(null);
  readonly deactivating = signal(false);
  readonly deactivationError = signal('');

  readonly searchForm = new FormGroup({
    id: new FormControl('', { nonNullable: true }),
    role: new FormControl<'USER' | 'LIBRARIAN' | 'ADMIN' | ''>('', { nonNullable: true }),
    banned: new FormControl<'true' | 'false' | ''>('', { nonNullable: true }),
    subscriptionExpiresOn: new FormControl('', { nonNullable: true }),
    provider: new FormControl('', { nonNullable: true }),
    providerSubject: new FormControl('', { nonNullable: true }),
    email: new FormControl('', { nonNullable: true }),
    displayName: new FormControl('', { nonNullable: true }),
    username: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!this.pendingDeactivation() || !dialog || dialog.open) return;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  ngOnInit(): void {
    void this.load(1);
  }

  focus(): void {
    this.heading().nativeElement.focus();
  }

  canDeactivate(account: AdminAccount): boolean {
    const session = this.auth.session();
    return (
      !account.deleted &&
      account.role !== 'ADMIN' &&
      !!session &&
      session.role === 'ADMIN' &&
      account.id !== session.id
    );
  }

  ngOnDestroy(): void {
    this.requestVersion++;
  }

  search(): Promise<void> {
    const value = this.searchForm.getRawValue();
    this.appliedFilters = {
      id: value.id.trim() || undefined,
      role: value.role || undefined,
      banned: value.banned === '' ? undefined : value.banned === 'true',
      subscriptionExpiresOn: value.subscriptionExpiresOn || undefined,
      provider: value.provider.trim() || undefined,
      providerSubject: value.providerSubject.trim() || undefined,
      email: value.email.trim() || undefined,
      displayName: value.displayName.trim() || undefined,
      username: value.username.trim() || undefined,
      sortBy: 'createdAt',
      direction: 'ASC',
    };
    return this.load(1);
  }

  clear(): void {
    this.searchForm.reset();
    void this.search();
  }

  requestDeactivation(account: AdminAccount): void {
    if (!this.canDeactivate(account) || this.deactivating()) return;
    const active = this.document.activeElement;
    this.trigger = active instanceof HTMLElement ? active : null;
    this.message.set('');
    this.deactivationError.set('');
    this.pendingDeactivation.set(account);
  }

  cancelDeactivation(event?: Event): void {
    event?.preventDefault();
    if (!this.deactivating()) this.closeDeactivation();
  }

  async confirmDeactivation(): Promise<void> {
    const account = this.pendingDeactivation();
    if (!account || this.deactivating() || !this.canDeactivate(account)) return;
    this.deactivating.set(true);
    this.deactivationError.set('');
    try {
      await this.api.deactivate(account.id);
      await this.load(this.accountPage()?.currentPage ?? 1);
      this.message.set('ADMIN.ACCOUNT_DEACTIVATED');
      this.closeDeactivation();
    } catch (error) {
      this.deactivationError.set(adminErrorKey(error));
      if (isStatus(error, 401, 403)) {
        this.error.set(adminErrorKey(error));
        this.accountPage.set(null);
        this.closeDeactivation();
      }
    } finally {
      this.deactivating.set(false);
    }
  }

  async load(page: number): Promise<void> {
    const version = ++this.requestVersion;
    this.loading.set(true);
    this.error.set('');
    try {
      const filters = { ...this.appliedFilters, page, pageSize: this.pageSize() };
      let result = await this.api.search(filters);
      if (result.totalPages > 0 && page > result.totalPages) {
        result = await this.api.search({ ...filters, page: result.totalPages });
      }
      if (version === this.requestVersion) this.accountPage.set(result);
    } catch (error) {
      if (version === this.requestVersion) {
        this.accountPage.set(null);
        this.error.set(adminErrorKey(error));
      }
    } finally {
      if (version === this.requestVersion) this.loading.set(false);
    }
  }

  setPageSize(size: number): void {
    this.pageSize.set(size);
    void this.load(1);
  }

  async refresh(): Promise<void> {
    const currentPage = this.accountPage()?.currentPage ?? 1;
    await this.load(currentPage);
  }

  trackError(error: unknown): void {
    this.error.set(adminErrorKey(error));
    if (isStatus(error, 401, 403)) this.accountPage.set(null);
  }

  private closeDeactivation(): void {
    this.pendingDeactivation.set(null);
    const trigger = this.trigger;
    afterNextRender(
      () => (trigger?.isConnected ? trigger.focus() : this.heading().nativeElement.focus()),
      { injector: this.injector },
    );
  }
}
