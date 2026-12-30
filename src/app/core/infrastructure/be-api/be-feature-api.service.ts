import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BeAuthApiService } from './be-auth-api.service';
import { BeCsrfService } from './be-csrf.service';

interface ApiEnvelope<T> {
  status: string;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class BeFeatureApiService {
  private readonly http = inject(HttpClient);
  private readonly csrf = inject(BeCsrfService);
  private readonly auth = inject(BeAuthApiService);
  private readonly baseUrl = environment.backendApiUrl.replace(/\/+$/, '');

  async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body: unknown = null,
    params?: HttpParams,
  ): Promise<T> {
    if (!this.baseUrl) throw new Error('Backend is not configured.');
    try {
      const response = await firstValueFrom(
        this.http.request<ApiEnvelope<T>>(method, `${this.baseUrl}${path}`, {
          body,
          params,
          withCredentials: true,
          headers: method === 'GET' ? undefined : this.csrf.headers(),
        }),
      );
      if (!response || response.status !== 'success' || !('data' in response)) {
        throw new Error('Invalid backend response.');
      }
      return response.data;
    } catch (error) {
      this.handleError(error);
      throw error;
    }
  }

  async requestNoContent(
    method: 'POST' | 'PUT' | 'DELETE',
    path: string,
    body: unknown = null,
    params?: HttpParams,
  ): Promise<void> {
    if (!this.baseUrl) throw new Error('Backend is not configured.');
    try {
      await firstValueFrom(
        this.http.request(method, `${this.baseUrl}${path}`, {
          body,
          params,
          withCredentials: true,
          headers: this.csrf.headers(),
          observe: 'response',
        }),
      );
    } catch (error) {
      this.handleError(error);
      throw error;
    }
  }

  private handleError(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      this.auth.clearSession();
    } else if (error instanceof HttpErrorResponse && error.status === 403) {
      this.auth.clearSession();
      void this.auth.refreshSession().catch((refreshError: unknown) =>
        console.error('Failed to refresh backend permissions:', refreshError),
      );
    }
  }
}
