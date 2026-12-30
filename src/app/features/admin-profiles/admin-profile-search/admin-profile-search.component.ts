import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { BeAuthApiService } from '../../../core/infrastructure/be-api/be-auth-api.service';
import { ProfileResponse } from '../../../core/infrastructure/be-api/be-profile-api.service';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { adminErrorKey, isStatus } from '../admin-error';
import {
  AdminProfile,
  AdminProfileItemPage,
  AdminProfileSearchFilters,
  AdminProfileSearchItemPage,
  AdminProfilesApiService,
} from '../admin-profiles-api.service';

type SearchMode = 'profiles' | 'accounts';
interface Confirmation {
  action: 'role' | 'deactivate';
  account: AdminProfile;
}

@Component({
  selector: 'app-admin-profile-search',
  imports: [ReactiveFormsModule, TranslocoPipe, PaginationComponent, NgTemplateOutlet],
  templateUrl: './admin-profile-search.component.html',
  styleUrls: [
    '../../master-catalog/backend-features.css',
    './admin-profile-search.component.css',
  ],
})
export class AdminProfileSearchComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminProfilesApiService);
  private readonly auth = inject(BeAuthApiService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private trigger: HTMLElement | null = null;
  private accountsVersion = 0;
  private profilesVersion = 0;
  // Pagination reuses the submitted filters, not edits that were never searched.
  private appliedFilters: AdminProfileSearchFilters = {};
  private appliedUsername = '';

  readonly viewRequested = output<string>();
  readonly updateRequested = output<string>();
  readonly createRequested = output<void>();

  readonly mode = signal<SearchMode>('profiles');
  readonly accountPage = signal<AdminProfileItemPage | null>(null);
  readonly profilePage = signal<AdminProfileSearchItemPage | null>(null);
  readonly accountPageSize = signal(50);
  readonly profilePageSize = signal(50);
  readonly loadingAccounts = signal(false);
  readonly loadingProfiles = signal(false);
  readonly busy = signal(false);
  readonly confirmation = signal<Confirmation | null>(null);
  readonly error = signal('');
  readonly message = signal('');

  readonly searchForm = new FormGroup({
    id: new FormControl('', { nonNullable: true }),
    role: new FormControl<'USER' | 'LIBRARIAN' | 'ADMIN' | ''>('', { nonNullable: true }),
    provider: new FormControl('', { nonNullable: true }),
    providerSubject: new FormControl('', { nonNullable: true }),
    email: new FormControl('', { nonNullable: true }),
    displayName: new FormControl('', { nonNullable: true }),
    username: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(/^\s*[A-Za-z0-9_.]{0,30}\s*$/)],
    }),
  });

  constructor() {
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog || dialog.open) return;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  ngOnInit(): void {
    void this.search();
  }

  ngOnDestroy(): void {
    this.accountsVersion++;
    this.profilesVersion++;
  }

  focus(): void {
    this.heading()?.nativeElement.focus();
  }

  setMode(mode: SearchMode): void {
    this.mode.set(mode);
    this.error.set('');
    this.message.set('');
    if (mode === 'accounts' && !this.accountPage()) void this.loadAccounts(1);
  }

  search(): Promise<void> {
    if (this.searchForm.invalid) return Promise.resolve();
    this.message.set('');
    const value = this.searchForm.getRawValue();
    this.appliedUsername = value.username.trim();
    this.appliedFilters = {
      id: value.id.trim() || undefined,
      role: value.role || undefined,
      provider: value.provider.trim() || undefined,
      providerSubject: value.providerSubject.trim() || undefined,
      email: value.email.trim() || undefined,
      displayName: value.displayName.trim() || undefined,
      sortBy: 'providerSubject',
      direction: 'ASC',
    };
    return this.loadProfiles(1);
  }

  clear(): void {
    this.searchForm.reset();
    void this.search();
  }

  async loadProfiles(page: number): Promise<void> {
    const version = ++this.profilesVersion;
    this.loadingProfiles.set(true);
    this.error.set('');
    try {
      const result = this.appliedUsername
        ? await this.findByUsername(this.appliedUsername)
        : await this.api.search({ ...this.appliedFilters, page, pageSize: this.profilePageSize() });
      if (version === this.profilesVersion) this.profilePage.set(result);
    } catch (error) {
      if (version === this.profilesVersion) {
        this.profilePage.set(null);
        this.handleError(error);
      }
    } finally {
      if (version === this.profilesVersion) this.loadingProfiles.set(false);
    }
  }

  async loadAccounts(page: number): Promise<void> {
    const version = ++this.accountsVersion;
    this.loadingAccounts.set(true);
    this.error.set('');
    try {
      const result = await this.api.list(page, this.accountPageSize());
      if (version === this.accountsVersion) this.accountPage.set(result);
    } catch (error) {
      if (version === this.accountsVersion) {
        this.accountPage.set(null);
        this.handleError(error);
      }
    } finally {
      if (version === this.accountsVersion) this.loadingAccounts.set(false);
    }
  }

  setProfilePageSize(size: number): void {
    this.profilePageSize.set(size);
    void this.loadProfiles(1);
  }

  setAccountPageSize(size: number): void {
    this.accountPageSize.set(size);
    void this.loadAccounts(1);
  }

  async refresh(): Promise<void> {
    const profiles = this.profilePage();
    const accounts = this.accountPage();
    await Promise.all([
      profiles ? this.loadProfiles(profiles.currentPage) : null,
      accounts ? this.loadAccounts(accounts.currentPage) : null,
    ]);
  }

  private async findByUsername(username: string): Promise<AdminProfileSearchItemPage> {
    try {
      const profile = await this.api.byUsername(username);
      return { items: [profile], currentPage: 1, totalItems: 1, totalPages: 1 };
    } catch (error) {
      if (!isStatus(error, 404)) throw error;
      return { items: [], currentPage: 1, totalItems: 0, totalPages: 0 };
    }
  }

  eligible(account: AdminProfile): boolean {
    const user = this.auth.session();
    return !!user && user.role === 'ADMIN' && account.id !== user.id && account.role !== 'ADMIN';
  }

  requestConfirmation(action: Confirmation['action'], account: AdminProfile): void {
    if (!this.eligible(account) || this.busy()) return;
    this.rememberTrigger();
    this.message.set('');
    this.confirmation.set({ action, account });
  }

  /** Profile results carry no role, so the account is loaded before offering deactivation. */
  async requestProfileDeactivate(profile: ProfileResponse): Promise<void> {
    if (!profile.userId || this.busy()) return;
    this.rememberTrigger();
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const account = await this.api.get(profile.userId);
      if (this.eligible(account)) this.confirmation.set({ action: 'deactivate', account });
      else this.message.set('ADMIN.PROTECTED');
    } catch (error) {
      this.handleError(error);
    } finally {
      this.busy.set(false);
    }
  }

  cancelConfirmation(event?: Event): void {
    event?.preventDefault();
    if (!this.busy()) this.closeConfirmation();
  }

  async confirm(): Promise<void> {
    const pending = this.confirmation();
    if (!pending || !this.eligible(pending.account) || this.busy()) return;
    const { action, account } = pending;
    this.busy.set(true);
    this.error.set('');
    try {
      if (action === 'role') {
        const updated = await this.api.setLibrarian(account.id, account.role === 'USER');
        this.accountPage.update((page) => page
          ? { ...page, items: page.items.map((item) => item.id === updated.id ? updated : item) }
          : page);
      } else {
        await this.api.deactivate(account.id);
        await this.refresh();
        this.message.set('ADMIN.ACCOUNT_DEACTIVATED');
      }
    } catch (error) {
      this.handleError(error);
    } finally {
      this.busy.set(false);
      this.closeConfirmation();
    }
  }

  private rememberTrigger(): void {
    const active = this.document.activeElement;
    this.trigger = active instanceof HTMLElement ? active : null;
  }

  private closeConfirmation(): void {
    this.confirmation.set(null);
    const trigger = this.trigger;
    afterNextRender(
      () => (trigger?.isConnected ? trigger.focus() : this.focus()),
      { injector: this.injector },
    );
  }

  private handleError(error: unknown): void {
    if (isStatus(error, 401, 403)) {
      this.accountPage.set(null);
      this.profilePage.set(null);
    }
    this.error.set(adminErrorKey(error));
  }
}
