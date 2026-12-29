import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  BeProfileApiService,
  ProfileSearchPage,
} from '../../../core/infrastructure/be-api/be-profile-api.service';
import { UserSearchResultComponent } from '../components/user-search-result/user-search-result.component';

@Component({
  selector: 'app-user-search',
  imports: [ReactiveFormsModule, TranslocoPipe, UserSearchResultComponent],
  templateUrl: './user-search.component.html',
  styleUrl: './user-search.component.css',
})
export class UserSearchComponent implements OnDestroy {
  private readonly api = inject(BeProfileApiService);
  private requestVersion = 0;
  readonly search = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(/^[A-Za-z0-9_.]{1,30}$/)],
  });
  readonly attempted = signal(false);
  readonly loading = signal(false);
  readonly error = signal<'auth' | 'request' | null>(null);
  readonly results = signal<ProfileSearchPage | null>(null);
  readonly submittedQuery = signal('');
  readonly requestedPage = signal(1);

  ngOnDestroy(): void {
    this.requestVersion++;
  }

  submit(): void {
    this.attempted.set(true);
    this.search.setValue(this.search.value.trim(), { emitEvent: false });
    if (this.search.invalid) return;
    this.submittedQuery.set(this.search.value);
    this.results.set(null);
    void this.loadPage(1);
  }

  async loadPage(page: number): Promise<void> {
    const query = this.submittedQuery();
    if (!query || page < 1 || page > 100_000) return;
    const version = ++this.requestVersion;
    this.requestedPage.set(page);
    this.loading.set(true);
    this.error.set(null);
    try {
      const results = await this.api.searchProfiles(query, page, 20);
      if (version === this.requestVersion) this.results.set(results);
    } catch (error) {
      if (version === this.requestVersion) {
        this.error.set(error instanceof HttpErrorResponse && error.status === 401 ? 'auth' : 'request');
      }
    } finally {
      if (version === this.requestVersion) this.loading.set(false);
    }
  }
}
