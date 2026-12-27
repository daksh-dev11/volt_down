import { STORAGE_KEYS } from './constants';

export function loadConfirmedReportIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CONFIRMED_REPORTS);
    if (!raw) return new Set();

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();

    return new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0));
  } catch {
    return new Set();
  }
}

export function saveConfirmedReportId(reportId: string): Set<string> {
  const next = loadConfirmedReportIds();
  if (!reportId) return next;

  next.add(reportId);
  try {
    localStorage.setItem(STORAGE_KEYS.CONFIRMED_REPORTS, JSON.stringify(Array.from(next)));
  } catch {
    // Ignore storage quota / private mode failures cleanly
  }
  return next;
}
