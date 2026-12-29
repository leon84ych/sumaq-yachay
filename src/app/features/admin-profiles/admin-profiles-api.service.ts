import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BeFeatureApiService } from '../../core/infrastructure/be-api/be-feature-api.service';
import { BackendPage } from '../../core/infrastructure/be-api/be-feature.models';

export interface AdminProfile {
  id: string;
  email: string;
  displayName: string | null;
  role: 'USER' | 'LIBRARIAN' | 'ADMIN';
}

@Injectable({ providedIn: 'root' })
export class AdminProfilesApiService {
  private readonly api = inject(BeFeatureApiService);
  private readonly path = '/api/v1/admin/profiles';

  list(page: number, pageSize: number): Promise<BackendPage<AdminProfile>> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.api.request('GET', this.path, null, params);
  }

  get(id: string): Promise<AdminProfile> {
    return this.api.request('GET', `${this.path}/${encodeURIComponent(id)}`);
  }

  setLibrarian(id: string, grant: boolean): Promise<AdminProfile> {
    return this.api.request(grant ? 'PUT' : 'DELETE', `${this.path}/${encodeURIComponent(id)}/librarian`);
  }
}
