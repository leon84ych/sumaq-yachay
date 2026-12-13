// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest';
import { ConfigService } from './config.service';

describe('ConfigService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('uses a fixed one-minute persistence timeout', () => {
    const service = new ConfigService();

    expect(service.getPersistenceTimeoutMs()).toBe(60_000);
    expect(service.persistenceTimeoutMs()).toBe(60_000);
  });

  it('disables LocalSampleData by default and persists explicit changes', () => {
    const service = new ConfigService();

    expect(service.isLocalSampleDataEnabled()).toBe(false);

    service.setLocalSampleDataEnabled(true);

    expect(service.isLocalSampleDataEnabled()).toBe(true);
    expect(localStorage.getItem('sumaq_yachay_local_sample_data_enabled')).toBe('true');
  });

  it('uses a configurable power-of-two maximum feed interval', () => {
    const service = new ConfigService();

    expect(service.getFeedMaxIntervalDays()).toBe(256);
    service.setFeedMaxIntervalDays(64);

    expect(service.getFeedMaxIntervalDays()).toBe(64);
    expect(service.feedMaxIntervalDays()).toBe(64);
    expect(localStorage.getItem('sumaq_yachay_feed_max_interval_days')).toBe('64');
    expect(() => service.setFeedMaxIntervalDays(30)).toThrow(RangeError);
  });
});
