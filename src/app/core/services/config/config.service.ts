import { Injectable, signal } from '@angular/core';
import { environment } from '../../../../environments/environment';

const LOCAL_SAMPLE_DATA_KEY = 'sumaq_yachay_local_sample_data_enabled';
const FEED_MAX_INTERVAL_DAYS_KEY = 'sumaq_yachay_feed_max_interval_days';
const DEFAULT_GAS_TIMEOUT_MS = 60_000;
export const DEFAULT_FEED_MAX_INTERVAL_DAYS = 256;
export type PersistenceProvider = 'gas' | 'google-drive';

@Injectable({
  providedIn: 'root',
})
export class ConfigService {
  private urlSignal = signal<string>(this.loadConfiguredUrl());
  private timeoutSignal = signal(DEFAULT_GAS_TIMEOUT_MS);
  private localSampleDataSignal = signal<boolean>(this.loadStoredLocalSampleDataEnabled());
  private feedMaxIntervalDaysSignal = signal<number>(this.loadStoredFeedMaxIntervalDays());

  readonly webAppUrl = this.urlSignal.asReadonly();
  readonly gasRequestTimeoutMs = this.timeoutSignal.asReadonly();
  readonly localSampleDataEnabled = this.localSampleDataSignal.asReadonly();
  readonly feedMaxIntervalDays = this.feedMaxIntervalDaysSignal.asReadonly();

  isGoogleDriveProvider(): boolean {
    return this.getPersistenceProvider() === 'google-drive';
  }

  getPersistenceProvider(): PersistenceProvider {
    return this.getWebAppUrl() ? 'gas' : 'google-drive';
  }

  getWebAppUrl(): string {
    return this.urlSignal();
  }

  getGasTimeoutMs(): number {
    return this.timeoutSignal();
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

  private loadConfiguredUrl(): string {
    const configured = environment.gasWebAppUrl.trim();
    if (!configured) return '';

    const normalized = this.normalizeWebAppUrl(configured);
    if (!normalized) {
      throw new Error(
        'environment.gasWebAppUrl must be an https://script.google.com/.../exec URL.',
      );
    }
    return normalized;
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

  private isPowerOfTwo(value: number): boolean {
    return Number.isSafeInteger(value) && value > 0 && Number.isInteger(Math.log2(value));
  }
}
