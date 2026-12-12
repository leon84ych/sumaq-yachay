import { Injectable, signal } from '@angular/core';
import { environment } from '../../../../environments/environment';

const WEB_APP_URL_KEY = 'sumaq_yachay_web_app_url';
const PERSISTENCE_PROVIDER_KEY = 'sumaq_yachay_persistence_provider';
const LOCAL_SAMPLE_DATA_KEY = 'sumaq_yachay_local_sample_data_enabled';
const FEED_MAX_INTERVAL_DAYS_KEY = 'sumaq_yachay_feed_max_interval_days';
const DEFAULT_GAS_TIMEOUT_MS = 60_000;
export const DEFAULT_FEED_MAX_INTERVAL_DAYS = 256;
const PREVIOUS_DEFAULT_WEB_APP_URL =
  'https://script.google.com/macros/s/AKfycbyQ541zFbZU4FEbXJM0ppG1cVdX35DGFToUzRBwH_m9OoDASUaHoZgN5KTECqZ7C_zjpg/exec';
export type PersistenceProvider = 'gas' | 'google-drive';

@Injectable({
  providedIn: 'root',
})
export class ConfigService {
  private urlSignal = signal<string>(this.loadStoredUrl());
  private timeoutSignal = signal(DEFAULT_GAS_TIMEOUT_MS);
  private localSampleDataSignal = signal<boolean>(this.loadStoredLocalSampleDataEnabled());
  private feedMaxIntervalDaysSignal = signal<number>(this.loadStoredFeedMaxIntervalDays());
  private persistenceProviderSignal = signal<PersistenceProvider>(this.loadPersistenceProvider());

  readonly webAppUrl = this.urlSignal.asReadonly();
  readonly gasRequestTimeoutMs = this.timeoutSignal.asReadonly();
  readonly localSampleDataEnabled = this.localSampleDataSignal.asReadonly();
  readonly feedMaxIntervalDays = this.feedMaxIntervalDaysSignal.asReadonly();
  readonly persistenceProvider = this.persistenceProviderSignal.asReadonly();

  isGoogleDriveProvider(): boolean {
    return this.persistenceProvider() === 'google-drive';
  }

  getPersistenceProvider(): PersistenceProvider {
    return this.persistenceProvider();
  }

  setPersistenceProvider(provider: PersistenceProvider): void {
    this.persistenceProviderSignal.set(provider);
    localStorage.setItem(PERSISTENCE_PROVIDER_KEY, provider);
  }

  getWebAppUrl(): string {
    return this.urlSignal();
  }

  getGasTimeoutMs(): number {
    return this.timeoutSignal();
  }

  setWebAppUrl(url: string): string {
    const normalized = this.normalizeWebAppUrl(url);
    if (normalized === null) {
      throw new Error('Enter a valid Google Apps Script Web App URL ending in /exec.');
    }

    const previous = this.getStoredWebAppUrl();
    this.urlSignal.set(normalized);
    if (normalized) {
      localStorage.setItem(WEB_APP_URL_KEY, normalized);
    } else {
      localStorage.removeItem(WEB_APP_URL_KEY);
    }

    return previous ?? '';
  }

  normalizeWebAppUrl(url: string): string | null {
    const trimmed = url.trim();
    if (!trimmed) {
      return '';
    }

    try {
      const parsed = new URL(trimmed);
      const isHttps = parsed.protocol === 'https:';
      const isGoogleAppsScript = parsed.hostname === 'script.google.com';
      const isExec = parsed.pathname.replace(/\/+$/, '').endsWith('/exec');
      if (!isHttps || !isGoogleAppsScript || !isExec) {
        return null;
      }
      return parsed.toString().replace(/\/+$/, '');
    } catch {
      return null;
    }
  }

  getStoredWebAppUrl(): string | null {
    try {
      return localStorage.getItem(WEB_APP_URL_KEY);
    } catch {
      return null;
    }
  }

  isLocalSampleDataEnabled(): boolean {
    return this.localSampleDataSignal();
  }

  setLocalSampleDataEnabled(enabled: boolean): void {
    this.localSampleDataSignal.set(enabled);
    localStorage.setItem(LOCAL_SAMPLE_DATA_KEY, String(enabled));
  }

  getFeedMaxIntervalDays(): number {
    return this.feedMaxIntervalDaysSignal();
  }

  setFeedMaxIntervalDays(days: number): void {
    if (!this.isPowerOfTwo(days)) {
      throw new RangeError('The maximum feed interval must be a positive power of two.');
    }

    this.feedMaxIntervalDaysSignal.set(days);
    localStorage.setItem(FEED_MAX_INTERVAL_DAYS_KEY, String(days));
  }

  private loadStoredUrl(): string {
    try {
      return localStorage.getItem(WEB_APP_URL_KEY) || PREVIOUS_DEFAULT_WEB_APP_URL;
    } catch {
      return PREVIOUS_DEFAULT_WEB_APP_URL;
    }
  }

  private loadStoredLocalSampleDataEnabled(): boolean {
    try {
      return localStorage.getItem(LOCAL_SAMPLE_DATA_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private loadStoredFeedMaxIntervalDays(): number {
    try {
      const stored = Number(localStorage.getItem(FEED_MAX_INTERVAL_DAYS_KEY));
      return this.isPowerOfTwo(stored) ? stored : DEFAULT_FEED_MAX_INTERVAL_DAYS;
    } catch {
      return DEFAULT_FEED_MAX_INTERVAL_DAYS;
    }
  }

  private loadPersistenceProvider(): PersistenceProvider {
    try {
      const stored = localStorage.getItem(PERSISTENCE_PROVIDER_KEY);
      if (stored === 'gas' || stored === 'google-drive') return stored;
    } catch {
      // Fall back to the deployment default.
    }
    return environment.persistenceProvider;
  }

  private isPowerOfTwo(value: number): boolean {
    return Number.isSafeInteger(value) && value > 0 && Number.isInteger(Math.log2(value));
  }
}
