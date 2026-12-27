import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS, SUBMIT_COOLDOWN_MS } from '../../src/lib/constants';
import {
  getCooldownRemainingMs,
  getCooldownRemainingSeconds,
  isCooldownActive,
  recordSubmissionTimestamp,
} from '../../src/lib/cooldown';

describe('30-second client-side submission cooldown', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('is inactive when no timestamp is stored', () => {
    expect(getCooldownRemainingMs(100_000)).toBe(0);
    expect(getCooldownRemainingSeconds(100_000)).toBe(0);
    expect(isCooldownActive(100_000)).toBe(false);
  });

  it('blocks submissions within 30 seconds and expires cleanly at 30s', () => {
    recordSubmissionTimestamp(1_000_000);
    expect(localStorage.getItem(STORAGE_KEYS.LAST_SUBMIT_TS)).toBe('1000000');

    expect(isCooldownActive(1_000_000 + 5_500)).toBe(true);
    expect(getCooldownRemainingMs(1_000_000 + 5_500)).toBe(SUBMIT_COOLDOWN_MS - 5_500);
    expect(getCooldownRemainingSeconds(1_000_000 + 5_500)).toBe(25);

    expect(isCooldownActive(1_000_000 + SUBMIT_COOLDOWN_MS)).toBe(false);
    expect(getCooldownRemainingSeconds(1_000_000 + SUBMIT_COOLDOWN_MS)).toBe(0);
  });
});
