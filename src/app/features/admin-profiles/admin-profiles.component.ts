import { HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Injector, OnDestroy, afterNextRender, effect, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BeAuthApiService } from '../../core/infrastructure/be-api/be-auth-api.service';
import { backendErrorKey } from '../../core/infrastructure/be-api/be-feature-error';
import { BackendPage } from '../../core/infrastructure/be-api/be-feature.models';
import { AdminProfile, AdminProfilesApiService } from './admin-profiles-api.service';

@Component({
  selector: 'app-admin-profiles',
  imports: [TranslocoPipe],
  templateUrl: './admin-profiles.component.html',
  styleUrl: '../master-catalog/backend-features.css',
})
export class AdminProfilesComponent implements OnDestroy {
  private readonly api = inject(AdminProfilesApiService);
  readonly auth = inject(BeAuthApiService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly confirmationHeading = viewChild<ElementRef<HTMLElement>>('confirmationHeading');
  private confirmationTrigger: HTMLElement | null = null;
  private version = 0;
  readonly page = signal<BackendPage<AdminProfile> | null>(null);
  readonly selected = signal<AdminProfile | null>(null);
  readonly pending = signal<AdminProfile | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');

  constructor() {
    effect(() => this.confirmationHeading()?.nativeElement.focus());
    void this.load(1);
  }

  ngOnDestroy(): void {
    this.version++;
  }

  async load(page: number): Promise<void> {
    if (page < 1 || page > 100_000 || this.loading()) return;
    const version = ++this.version;
    this.loading.set(true);
    this.error.set('');
    this.selected.set(null);
    this.pending.set(null);
    try {
      const result = await this.api.list(page, 50);
      if (version === this.version) this.page.set(result);
    } catch (error) {
      if (version === this.version) {
        this.page.set(null);
        this.error.set(backendErrorKey(error));
      }
    } finally {
      if (version === this.version) this.loading.set(false);
    }
  }

  async view(profile: AdminProfile): Promise<void> {
    if (this.loading() || this.saving()) return;
    const version = ++this.version;
    this.loading.set(true);
    this.error.set('');
    this.pending.set(null);
    try {
      const result = await this.api.get(profile.id);
      if (version === this.version) this.selected.set(result);
    } catch (error) {
      if (version === this.version) {
        this.selected.set(null);
        this.handleError(error);
      }
    } finally {
      if (version === this.version) this.loading.set(false);
    }
  }

  eligible(profile: AdminProfile): boolean {
    const user = this.auth.session();
    return !!user && user.role === 'ADMIN' && profile.id !== user.id &&
      (profile.role === 'USER' || profile.role === 'LIBRARIAN');
  }

  requestChange(profile: AdminProfile): void {
    if (this.eligible(profile) && !this.saving()) {
      this.confirmationTrigger = this.document.activeElement instanceof HTMLElement
        ? this.document.activeElement
        : null;
      this.pending.set(profile);
    }
  }

  cancelChange(): void {
    this.pending.set(null);
    const trigger = this.confirmationTrigger;
    afterNextRender(() => trigger?.focus(), { injector: this.injector });
  }

  async confirmChange(): Promise<void> {
    const profile = this.pending();
    if (!profile || !this.eligible(profile) || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const updated = await this.api.setLibrarian(profile.id, profile.role === 'USER');
      this.page.update((page) => page
        ? { ...page, rows: page.rows.map((row) => row.id === updated.id ? updated : row) }
        : page);
      this.selected.update((selected) => selected?.id === updated.id ? updated : selected);
      this.cancelChange();
    } catch (error) {
      this.cancelChange();
      this.handleError(error);
    } finally {
      this.saving.set(false);
    }
  }

  private handleError(error: unknown): void {
    this.error.set(backendErrorKey(error));
    if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
      this.page.set(null);
      this.selected.set(null);
    }
  }
}
