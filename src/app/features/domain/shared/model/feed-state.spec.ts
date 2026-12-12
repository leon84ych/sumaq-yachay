import { describe, expect, it } from 'vitest';
import { feedStateFromRaw, feedStateToRaw } from './domain-shared-model';

describe('Feed state serialization', () => {
  it('serializes Drive columns and restores dates and numbers', () => {
    const lastSeen = new Date('2026-12-12T10:00:00.000Z');
    const lastReview = new Date('2026-12-12T11:00:00.000Z');
    const raw = feedStateToRaw({
      affinity: 0.75,
      forgotten: 2,
      recalled: 3,
      interval: 8,
      easeFactor: 2.5,
      complexity: 4,
      lastSeen,
      lastReview,
    });

    expect(raw).toEqual({
      affinity: 0.75,
      forgotten: 2,
      recalled: 3,
      interval: 8,
      easeFactor: 2.5,
      complexity: 4,
      lastSeen: lastSeen.toISOString(),
      lastReview: lastReview.toISOString(),
    });
    expect(feedStateFromRaw(raw)).toEqual({
      affinity: 0.75,
      forgotten: 2,
      recalled: 3,
      interval: 8,
      easeFactor: 2.5,
      complexity: 4,
      lastSeen,
      lastReview,
    });
  });

  it('omits blank and invalid state', () => {
    expect(
      feedStateFromRaw({
        interval: '',
        complexity: 'not-a-number',
        lastSeen: '',
      }),
    ).toEqual({});
    expect(
      feedStateToRaw({
        interval: Number.NaN,
        lastSeen: undefined,
      }),
    ).toEqual({});
  });
});
