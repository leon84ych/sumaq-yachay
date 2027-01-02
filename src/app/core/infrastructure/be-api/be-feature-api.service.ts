import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, firstValueFrom, map, throwError } from 'rxjs';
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
      return this.unwrap(response);
    } catch (error) {
      this.handleError(error);
      throw error;
    }
  }

  /** Cancellable GET: unsubscribing aborts the request. */
  get$<T>(path: string, params?: HttpParams): Observable<T> {
    if (!this.baseUrl) return throwError(() => new Error('Backend is not configured.'));
    return this.http
      .get<ApiEnvelope<T>>(`${this.baseUrl}${path}`, { params, withCredentials: true })
      .pipe(
        map((response) => this.unwrap(response)),
        catchError((error: unknown) => {
          this.handleError(error);
          return throwError(() => error);
        }),
      );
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

  private unwrap<T>(response: ApiEnvelope<T> | null): T {
    if (!response || response.status !== 'success' || !('data' in response)) {
      throw new Error('Invalid backend response.');
    }
    return response.data;
  }

  private handleError(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      this.auth.clearSession();
    }
  }
}
