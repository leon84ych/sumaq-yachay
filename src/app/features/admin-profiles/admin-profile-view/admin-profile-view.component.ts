import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ProfileResponse } from '../../../core/infrastructure/be-api/be-profile-api.service';
import { adminErrorKey, isStatus } from '../admin-error';
import { AdminProfile, AdminProfilesApiService } from '../admin-profiles-api.service';

@Component({
  selector: 'app-admin-profile-view',
  imports: [TranslocoPipe],
  templateUrl: './admin-profile-view.component.html',
  styleUrl: '../../master-catalog/backend-features.css',
})
export class AdminProfileViewComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminProfilesApiService);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private destroyed = false;

  readonly userId = input.required<string>();
  readonly editRequested = output<string>();
  readonly closed = output<void>();

  readonly account = signal<AdminProfile | null>(null);
  readonly profile = signal<ProfileResponse | null>(null);
  readonly missing = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus());
  }

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    this.missing.set(false);
    this.account.set(null);
    this.profile.set(null);
    try {
      const account = await this.api.get(this.userId());
      if (this.destroyed) return;
      this.account.set(account);
      const profile = await this.api.getProfile(account.id);
      if (!this.destroyed) this.profile.set(profile);
    } catch (error) {
      if (this.destroyed) return;
      // Only a missing profile (the account itself loaded) offers creation.
      if (this.account() && isStatus(error, 404)) {
        this.missing.set(true);
      } else {
        this.account.set(null);
        this.error.set(adminErrorKey(error));
      }
    } finally {
      this.loading.set(false);
    }
  }
}
