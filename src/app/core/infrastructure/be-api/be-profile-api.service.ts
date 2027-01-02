import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BeAuthApiService } from './be-auth-api.service';
import { BeCsrfService } from './be-csrf.service';

export type ProfileVisibility = 'PUBLIC' | 'PRIVATE' | 'READING_CLUBS_ONLY';

export interface ProfileResponse {
  id?: string;
  userId?: string;
  username?: string | null;
  profilePictureUrl?: string | null;
  bio?: string | null;
  profession?: string | null;
  birthDate?: string | null;
  showAge?: boolean | null;
  countryCode?: string | null;
  city?: string | null;
  visibility?: ProfileVisibility | null;
  age?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProfileSearchPage {
  rows: (ProfileResponse & { username: string })[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ProfileUpdateRequest {
  username?: string | null;
  bio?: string | null;
  profession?: string | null;
  birthDate?: string | null;
  showAge?: boolean;
  countryCode: string | null;
  city?: string | null;
  visibility: ProfileVisibility;
}

export interface UsernameAvailability {
  available: boolean;
  username: string;
}

interface ApiEnvelope<T> {
  status: string;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class BeProfileApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(BeAuthApiService);
  private readonly csrf = inject(BeCsrfService);
  private readonly baseUrl = environment.backendApiUrl.replace(/\/+$/, '');

  getMe(): Promise<ProfileResponse> {
    return this.get<ProfileResponse>(`${this.baseUrl}/api/v1/profiles/me`);
  }

  getByUsername(username: string): Promise<ProfileResponse> {
    return this.get<ProfileResponse>(
      `${this.baseUrl}/api/v1/profiles/by-username/${encodeURIComponent(username)}`,
    );
  }

  async searchProfiles(search: string, page: number, pageSize: number): Promise<ProfileSearchPage> {
    const response = await this.withSession(
      firstValueFrom(
        this.http.get<ApiEnvelope<ProfileSearchPage>>(`${this.baseUrl}/api/v1/profiles`, {
          withCredentials: true,
          params: { search, page, pageSize },
        }),
      ),
    );
    return this.unwrap(response);
  }

  updateMe(request: ProfileUpdateRequest): Promise<ProfileResponse> {
    return this.request<ProfileResponse>('PUT', `${this.baseUrl}/api/v1/profiles/me`, request);
  }

  updateUsername(username: string): Promise<ProfileResponse> {
    return this.request<ProfileResponse>('PATCH', `${this.baseUrl}/api/v1/profiles/me/username`, {
      username,
    });
  }

  updateVisibility(visibility: ProfileVisibility): Promise<ProfileResponse> {
    return this.request<ProfileResponse>('PATCH', `${this.baseUrl}/api/v1/profiles/me/visibility`, {
      visibility,
    });
  }

  async usernameAvailability(username: string): Promise<UsernameAvailability> {
    const response = await this.withSession(
      firstValueFrom(
        this.http.get<ApiEnvelope<{ available: boolean; username?: string }>>(
          `${this.baseUrl}/api/v1/profiles/username-availability`,
          {
            withCredentials: true,
            params: { username },
          },
        ),
      ),
    );
    const data = this.unwrap(response);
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
    return this.withSession(
      firstValueFrom(
        this.http.delete<void>(`${this.baseUrl}/api/v1/profiles/me/picture`, {
          withCredentials: true,
          headers: this.csrf.headers(),
        }),
      ),
    );
  }

  getPictureBlob(url: string): Promise<Blob> {
    const resolved =
      url.startsWith('http://') || url.startsWith('https://')
        ? url
        : `${this.baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
    return this.withSession(
      firstValueFrom(this.http.get(resolved, { withCredentials: true, responseType: 'blob' })),
    );
  }

  getPictureUrlByUsername(username: string): string {
    return `${this.baseUrl}/api/v1/profiles/by-username/${encodeURIComponent(username)}/picture`;
  }

  private async get<T extends object>(url: string): Promise<T> {
    const response = await this.withSession(
      firstValueFrom(this.http.get<ApiEnvelope<T>>(url, { withCredentials: true })),
    );
    return this.unwrap(response);
  }

  private async request<T extends object>(
    method: 'POST' | 'PUT' | 'PATCH',
    url: string,
    body: unknown,
  ): Promise<T> {
    const response = await this.withSession(
      firstValueFrom(
        this.http.request<ApiEnvelope<T>>(method, url, {
          body,
          withCredentials: true,
          headers: this.csrf.headers(),
        }),
      ),
    );
    return this.unwrap(response);
  }

  private unwrap<T>(response: ApiEnvelope<T>): T {
    if (!response || response.status !== 'success' || !('data' in response)) {
      throw new Error('Invalid backend response.');
    }
    return response.data;
  }

  private async withSession<T>(request: Promise<T>): Promise<T> {
    try {
      return await request;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.auth.clearSession();
      }
      throw error;
    }
  }
}
