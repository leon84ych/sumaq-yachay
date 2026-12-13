import { Injectable, signal } from '@angular/core';

const LOCAL_SAMPLE_DATA_KEY = 'sumaq_yachay_local_sample_data_enabled';
const FEED_MAX_INTERVAL_DAYS_KEY = 'sumaq_yachay_feed_max_interval_days';
export const DEFAULT_FEED_MAX_INTERVAL_DAYS = 256;
export const PERSISTENCE_TIMEOUT_MS = 60_000;

@Injectable({
  providedIn: 'root',
})
export class ConfigService {
  private localSampleDataSignal = signal<boolean>(this.loadStoredLocalSampleDataEnabled());
  private feedMaxIntervalDaysSignal = signal<number>(this.loadStoredFeedMaxIntervalDays());

  readonly persistenceTimeoutMs = signal(PERSISTENCE_TIMEOUT_MS).asReadonly();
  readonly localSampleDataEnabled = this.localSampleDataSignal.asReadonly();
  readonly feedMaxIntervalDays = this.feedMaxIntervalDaysSignal.asReadonly();

  getPersistenceTimeoutMs(): number {
    return PERSISTENCE_TIMEOUT_MS;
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
