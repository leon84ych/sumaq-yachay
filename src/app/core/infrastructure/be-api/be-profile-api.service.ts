import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BeCsrfService } from './be-csrf.service';

export type ProfileVisibility = 'PUBLIC' | 'PRIVATE' | 'READING_CLUBS_ONLY';

export interface ProfileResponse {
  id?: string;
  userId?: string;
  username: string;
  profilePictureUrl?: string | null;
  bio?: string | null;
  profession?: string | null;
  birthDate?: string | null;
  showAge?: boolean | null;
  socialAccounts?: {
    instagram?: string | null;
    facebook?: string | null;
    x?: string | null;
    threads?: string | null;
  } | null;
  countryCode?: string | null;
  city?: string | null;
  visibility?: ProfileVisibility | null;
  age?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProfileSearchPage {
  rows: ProfileResponse[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ProfileUpdateRequest {
  username: string;
  bio: string;
  profession: string;
  birthDate: string | null;
  showAge: boolean;
  instagramUsername: string;
  facebookUsername: string;
  xUsername: string;
  threadsUsername: string;
  countryCode: string | null;
  city: string;
  visibility: ProfileVisibility;
}

export interface UsernameAvailability {
  available: boolean;
  username: string;
}

interface ApiEnvelope<T> {
  data: T;
}

@Injectable({ providedIn: 'root' })
export class BeProfileApiService {
  private readonly http = inject(HttpClient);
  private readonly csrf = inject(BeCsrfService);
  private readonly baseUrl = environment.backendApiUrl.replace(/\/+$/, '');

  getMe(): Promise<ProfileResponse> {
    return this.get<ProfileResponse>(`${this.baseUrl}/api/v1/profiles/me`);
  }

  getByUserId(userId: string): Promise<ProfileResponse> {
    return this.get<ProfileResponse>(
      `${this.baseUrl}/api/v1/profiles/${encodeURIComponent(userId)}`,
    );
  }

  getByUsername(username: string): Promise<ProfileResponse> {
    return this.get<ProfileResponse>(
      `${this.baseUrl}/api/v1/profiles/by-username/${encodeURIComponent(username)}`,
    );
  }

  async searchProfiles(search: string, page: number, pageSize: number): Promise<ProfileSearchPage> {
    const response = await firstValueFrom(
      this.http.get<ApiEnvelope<ProfileSearchPage>>(`${this.baseUrl}/api/v1/profiles`, {
        withCredentials: true,
        params: { search, page, pageSize },
      }),
    );
    return response.data;
  }

  updateMe(request: ProfileUpdateRequest): Promise<ProfileResponse> {
    return this.request<ProfileResponse>(
      'PUT',
      `${this.baseUrl}/api/v1/profiles/me`,
      request,
    );
  }

  async usernameAvailability(username: string): Promise<UsernameAvailability> {
    const response = await firstValueFrom(
      this.http.get<ApiEnvelope<{ available: boolean; username?: string }> | {
        available: boolean;
        username?: string;
      }>(`${this.baseUrl}/api/v1/profiles/username-availability`, {
        withCredentials: true,
        params: { username },
      }),
    );
    const data = 'data' in response ? response.data : response;
    return { available: Boolean(data.available), username: data.username ?? username };
  }

  uploadPicture(file: File): Promise<ProfileResponse> {
    const form = new FormData();
    form.set('file', file, file.name);
    return this.request<ProfileResponse>(
      'POST',
      `${this.baseUrl}/api/v1/profiles/me/picture`,
      form,
    );
  }

  removePicture(): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.baseUrl}/api/v1/profiles/me/picture`, {
        withCredentials: true,
        headers: this.csrf.headers(),
      }),
    );
  }

  getPictureBlob(url: string): Promise<Blob> {
    const resolved = url.startsWith('http://') || url.startsWith('https://')
      ? url
      : `${this.baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
    return firstValueFrom(
      this.http.get(resolved, { withCredentials: true, responseType: 'blob' }),
    );
  }

  getPictureUrl(userId: string): string {
    return `${this.baseUrl}/api/v1/profiles/${encodeURIComponent(userId)}/picture`;
  }

  getPictureUrlByUsername(username: string): string {
    return `${this.baseUrl}/api/v1/profiles/by-username/${encodeURIComponent(username)}/picture`;
  }

  private async get<T extends object>(url: string): Promise<T> {
    const response = await firstValueFrom(
      this.http.get<ApiEnvelope<T> | T>(url, { withCredentials: true }),
    );
    return 'data' in response ? response.data : response;
  }

  private async request<T extends object>(
    method: 'POST' | 'PUT',
    url: string,
    body: unknown,
  ): Promise<T> {
    const response = await firstValueFrom(
      this.http.request<ApiEnvelope<T> | T>(method, url, {
        body,
        withCredentials: true,
        headers: this.csrf.headers(),
      }),
    );
    return 'data' in response ? response.data : response;
  }

}
