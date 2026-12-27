import { describe, expect, it } from 'vitest';
import {
  formatConfirmationStatus,
  formatIstTimestamp,
  formatRelativeTime,
} from '../../src/lib/time';

describe('Relative timestamps and confirmation status', () => {
  const baseMs = Date.parse('2026-12-27T13:35:00.000Z'); // 7:05 PM IST

  it('formats minutes, hours, and days with exact singular/plural grammar', () => {
    expect(formatRelativeTime(new Date(baseMs - 10_000).toISOString(), baseMs)).toBe('1 min ago');
    expect(formatRelativeTime(new Date(baseMs - 60_000).toISOString(), baseMs)).toBe('1 min ago');
    expect(formatRelativeTime(new Date(baseMs - 12 * 60_000).toISOString(), baseMs)).toBe(
      '12 mins ago',
    );
    expect(formatRelativeTime(new Date(baseMs - 60 * 60_000).toISOString(), baseMs)).toBe('1 hr ago');
    expect(formatRelativeTime(new Date(baseMs - 5 * 60 * 60_000).toISOString(), baseMs)).toBe(
      '5 hrs ago',
    );
    expect(formatRelativeTime(new Date(baseMs - 24 * 60 * 60_000).toISOString(), baseMs)).toBe(
      '1 day ago',
    );
    expect(formatRelativeTime(new Date(baseMs - 3 * 24 * 60 * 60_000).toISOString(), baseMs)).toBe(
      '3 days ago',
    );
  });

  it('formats IST timestamp cleanly with IST suffix', () => {
    const formatted = formatIstTimestamp('2026-12-27T13:35:00.000Z');
    expect(formatted).toContain('27 Dec 2026');
    expect(formatted).toContain('7:05');
    expect(formatted.toUpperCase()).toContain('PM');
    expect(formatted).toContain('IST');
  });

  it('formats confirmation status for 0 and >= 1 confirmations', () => {
    expect(
      formatConfirmationStatus(
        {
          createdAt: new Date(baseMs - 15 * 60_000).toISOString(),
          confirmationCount: 0,
          lastConfirmedAt: null,
        },
        baseMs,
      ),
    ).toBe('Last reported 15 mins ago');

    expect(
      formatConfirmationStatus(
        {
          createdAt: new Date(baseMs - 3 * 60 * 60_000).toISOString(),
          confirmationCount: 2,
          lastConfirmedAt: new Date(baseMs - 10 * 60_000).toISOString(),
        },
        baseMs,
      ),
    ).toBe('Marked working by 2 driver(s) · Last confirmed 10 mins ago');
  });
});
