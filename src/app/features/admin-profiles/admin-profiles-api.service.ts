import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BeFeatureApiService } from '../../core/infrastructure/be-api/be-feature-api.service';
import { ProfileResponse } from '../../core/infrastructure/be-api/be-profile-api.service';

export interface AdminProfile {
  id: string;
  email: string;
  displayName: string | null;
  role: 'USER' | 'LIBRARIAN' | 'ADMIN';
}

export interface AdminProfileItemPage {
  items: AdminProfile[];
  currentPage: number;
  totalItems: number;
  totalPages: number;
}

export interface AdminProfileSearchItemPage {
  items: ProfileResponse[];
  currentPage: number;
  totalItems: number;
  totalPages: number;
}

export interface AdminProfileSearchFilters {
  id?: string;
  role?: 'USER' | 'LIBRARIAN' | 'ADMIN';
  provider?: string;
  providerSubject?: string;
  email?: string;
  displayName?: string;
  sortBy?: 'id' | 'provider' | 'providerSubject' | 'email' | 'displayName' | 'role' | 'createdAt' | 'updatedAt' | 'lastLoginAt';
  direction?: 'ASC' | 'DESC';
  page?: number;
  pageSize?: number;
}

export interface AdminProfileWrite {
  username?: string | null;
  bio?: string | null;
  instagramUsername?: string | null;
  facebookUsername?: string | null;
  xUsername?: string | null;
  threadsUsername?: string | null;
  countryCode?: string | null;
  city?: string | null;
  profession?: string | null;
  birthDate?: string | null;
  showAge?: boolean;
  visibility?: 'PUBLIC' | 'PRIVATE' | 'READING_CLUBS_ONLY';
}

@Injectable({ providedIn: 'root' })
export class AdminProfilesApiService {
  private readonly api = inject(BeFeatureApiService);
  private readonly path = '/api/v1/admin/profiles';

  list(page: number, pageSize: number): Promise<AdminProfileItemPage> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.api.request('GET', this.path, null, params);
  }

  get(id: string): Promise<AdminProfile> {
    return this.api.request('GET', `${this.path}/${encodeURIComponent(id)}`);
  }

  setLibrarian(id: string, grant: boolean): Promise<AdminProfile> {
    return this.api.request(grant ? 'PUT' : 'DELETE', `${this.path}/${encodeURIComponent(id)}/librarian`);
  }

  search(filters: AdminProfileSearchFilters): Promise<AdminProfileSearchItemPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.api.request('GET', `${this.path}/search`, null, params);
  }

  byUsername(username: string): Promise<ProfileResponse> {
    return this.api.request('GET', `${this.path}/by-username/${encodeURIComponent(username)}`);
  }

  getProfile(userId: string): Promise<ProfileResponse> {
    return this.api.request('GET', `${this.path}/${encodeURIComponent(userId)}/profile`);
  }

  createProfile(userId: string, profile: AdminProfileWrite): Promise<ProfileResponse> {
    return this.api.request('POST', `${this.path}/${encodeURIComponent(userId)}/profile`, profile);
  }

  updateProfile(userId: string, profile: AdminProfileWrite): Promise<ProfileResponse> {
    return this.api.request('PUT', `${this.path}/${encodeURIComponent(userId)}/profile`, profile);
  }

  deactivate(userId: string): Promise<void> {
    return this.api.requestNoContent('DELETE', `${this.path}/${encodeURIComponent(userId)}`);
  }
}
