// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest';
import { ConfigService } from './config.service';

describe('ConfigService LocalSampleData mode', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('uses a fixed one-minute Google Apps Script timeout', () => {
    localStorage.setItem('sumaq_yachay_gas_timeout_ms', '360000');
    const service = new ConfigService();

    expect(service.getGasTimeoutMs()).toBe(60_000);
    expect(service.gasRequestTimeoutMs()).toBe(60_000);
  });

  it('disables LocalSampleData by default and persists explicit changes', () => {
    const service = new ConfigService();

    expect(service.isLocalSampleDataEnabled()).toBe(false);

    service.setLocalSampleDataEnabled(true);

    expect(service.isLocalSampleDataEnabled()).toBe(true);
    expect(localStorage.getItem('sumaq_yachay_local_sample_data_enabled')).toBe('true');
  });

  it('normalizes and validates Web App URLs', () => {
    const service = new ConfigService();

    expect(service.normalizeWebAppUrl('  https://script.google.com/macros/s/test-deployment/exec///  '))
      .toBe('https://script.google.com/macros/s/test-deployment/exec');
    expect(service.normalizeWebAppUrl('')).toBe('');
    expect(service.normalizeWebAppUrl('https://example.com/exec')).toBeNull();
  });

  it('does not treat a trailing slash as an endpoint change', () => {
    const service = new ConfigService();
    const url = 'https://script.google.com/macros/s/test-deployment/exec';

    service.setWebAppUrl(url);

    expect(service.normalizeWebAppUrl(url + '/')).toBe(url);
    expect(service.getStoredWebAppUrl()).toBe(url);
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
