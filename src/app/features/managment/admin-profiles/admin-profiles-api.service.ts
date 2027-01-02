import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BeFeatureApiService } from '../../../core/infrastructure/be-api/be-feature-api.service';
import { ProfileVisibility } from '../../../core/infrastructure/be-api/be-profile-api.service';

export type AccountRole = 'USER' | 'LIBRARIAN' | 'ADMIN';

export interface AdminAccount {
  id: string;
  provider?: string | null;
  providerSubject?: string | null;
  email?: string | null;
  displayName?: string | null;
  pictureUrl?: string | null;
  role: AccountRole;
  deleted?: boolean;
  banned?: boolean;
  subscriptionExpiresOn?: string | null;
  username?: string | null;
  profilePictureUrl?: string | null;
  bio?: string | null;
  countryCode?: string | null;
  city?: string | null;
  profession?: string | null;
  birthDate?: string | null;
  showAge?: boolean | null;
  age?: number | null;
  visibility?: ProfileVisibility | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  lastLoginAt?: string | null;
}

export interface AdminAccountPage {
  items: AdminAccount[];
  currentPage: number;
  totalItems: number;
  totalPages: number;
}

export type AdminAccountSortField =
  | 'id'
  | 'provider'
  | 'providerSubject'
  | 'email'
  | 'displayName'
  | 'role'
  | 'createdAt'
  | 'updatedAt'
  | 'lastLoginAt'
  | 'username'
  | 'banned'
  | 'subscriptionExpiresOn';

export interface AdminAccountSearchFilters {
  id?: string;
  role?: AccountRole;
  banned?: boolean;
  subscriptionExpiresOn?: string;
  provider?: string;
  providerSubject?: string;
  email?: string;
  displayName?: string;
  username?: string;
  sortBy?: AdminAccountSortField;
  direction?: 'ASC' | 'DESC';
  page?: number;
  pageSize?: number;
}

export interface AdminAccountProfileUpdate {
  username?: string | null;
  bio?: string | null;
  countryCode?: string | null;
  city?: string | null;
  profession?: string | null;
  birthDate?: string | null;
  showAge?: boolean;
  visibility?: ProfileVisibility;
}

@Injectable({ providedIn: 'root' })
export class AdminProfilesApiService {
  private readonly api = inject(BeFeatureApiService);
  private readonly path = '/api/v1/admin/profiles';

  list(page = 1, pageSize = 50): Promise<AdminAccountPage> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.api.request('GET', this.path, null, params);
  }

  search(filters: AdminAccountSearchFilters): Promise<AdminAccountPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        params = params.set(key, String(value).trim());
      }
    }
    return this.api.request('GET', `${this.path}/search`, null, params);
  }

  get(id: string): Promise<AdminAccount> {
    return this.api.request('GET', `${this.path}/${encodeURIComponent(id)}`);
  }

  updateProfile(id: string, profile: AdminAccountProfileUpdate): Promise<AdminAccount> {
    return this.api.request('PUT', `${this.path}/${encodeURIComponent(id)}`, profile);
  }

  setLibrarian(id: string, grant: boolean): Promise<void> {
    return this.api.requestNoContent(
      grant ? 'PUT' : 'DELETE',
      `${this.path}/${encodeURIComponent(id)}/librarian`,
    );
  }

  setBanned(id: string, banned: boolean): Promise<void> {
    return this.api.requestNoContent(
      banned ? 'PUT' : 'DELETE',
      `${this.path}/${encodeURIComponent(id)}/ban`,
    );
  }

  setSubscription(id: string, subscriptionExpiresOn: string): Promise<void> {
    return this.api.requestNoContent('PUT', `${this.path}/${encodeURIComponent(id)}/subscription`, {
      subscriptionExpiresOn,
    });
  }

  clearSubscription(id: string): Promise<void> {
    return this.api.requestNoContent(
      'DELETE',
      `${this.path}/${encodeURIComponent(id)}/subscription`,
    );
  }

  deactivate(id: string): Promise<void> {
    return this.api.requestNoContent('DELETE', `${this.path}/${encodeURIComponent(id)}`);
  }
}
