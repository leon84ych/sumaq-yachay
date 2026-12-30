import { DOCUMENT } from '@angular/common';
import { Component, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AdminProfileFormComponent } from './admin-profile-form/admin-profile-form.component';
import { AdminProfileSearchComponent } from './admin-profile-search/admin-profile-search.component';
import { AdminProfileViewComponent } from './admin-profile-view/admin-profile-view.component';

type AdminScreen =
  | { name: 'search' }
  | { name: 'view'; userId: string }
  | { name: 'form'; userId: string | null };

@Component({
  selector: 'app-admin-profiles',
  imports: [
    TranslocoPipe,
    AdminProfileSearchComponent,
    AdminProfileViewComponent,
    AdminProfileFormComponent,
  ],
  template: `
    <section class="backend-feature">
      <h1>{{ 'ADMIN.TITLE' | transloco }}</h1>
      <p>{{ 'ADMIN.DESCRIPTION' | transloco }}</p>
      @if (notice()) { <p role="status">{{ notice() | transloco }}</p> }

      <!-- Stays in the DOM so filters and page survive viewing or editing a profile. -->
      <div [hidden]="screen().name !== 'search'">
        <app-admin-profile-search (viewRequested)="openView($event)"
          (updateRequested)="openForm($event)" (createRequested)="openForm(null)" />
      </div>
      @if (screen(); as current) {
        @if (current.name === 'view') {
          <app-admin-profile-view [userId]="current.userId" (editRequested)="openForm($event)"
            (closed)="showSearch()" />
        } @else if (current.name === 'form') {
          <app-admin-profile-form [userId]="current.userId" (saved)="onSaved($event)"
            (cancelled)="showSearch()" />
        }
      }
    </section>
  `,
  styleUrl: '../master-catalog/backend-features.css',
})
export class AdminProfilesComponent {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly search = viewChild.required(AdminProfileSearchComponent);
  private trigger: HTMLElement | null = null;

  readonly screen = signal<AdminScreen>({ name: 'search' });
  readonly notice = signal('');

  openView(userId: string): void {
    this.open({ name: 'view', userId });
  }

  openForm(userId: string | null): void {
    this.open({ name: 'form', userId });
  }

  showSearch(): void {
    this.screen.set({ name: 'search' });
    this.notice.set('');
    const trigger = this.trigger;
    afterNextRender(
      () => (trigger?.isConnected ? trigger.focus() : this.search().focus()),
      { injector: this.injector },
    );
  }

  onSaved(result: { userId: string; created: boolean }): void {
    this.screen.set({ name: 'view', userId: result.userId });
    this.notice.set(result.created ? 'ADMIN.PROFILE_CREATED' : 'ADMIN.PROFILE_SAVED');
    void this.search().refresh();
  }

  private open(screen: AdminScreen): void {
    if (this.screen().name === 'search') {
      const active = this.document.activeElement;
      this.trigger = active instanceof HTMLElement ? active : null;
    }
    this.notice.set('');
    this.screen.set(screen);
  }
}
