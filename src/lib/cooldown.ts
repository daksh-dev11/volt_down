import { STORAGE_KEYS, SUBMIT_COOLDOWN_MS } from './constants';

function readLastSubmitTs(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LAST_SUBMIT_TS);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function getCooldownRemainingMs(nowMs = Date.now()): number {
  const lastTs = readLastSubmitTs();
  if (lastTs === null) return 0;
  const elapsed = nowMs - lastTs;
  if (elapsed >= SUBMIT_COOLDOWN_MS) return 0;
  return Math.max(0, SUBMIT_COOLDOWN_MS - elapsed);
}

export function getCooldownRemainingSeconds(nowMs = Date.now()): number {
  const remainingMs = getCooldownRemainingMs(nowMs);
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / 1000);
}

export function isCooldownActive(nowMs = Date.now()): boolean {
  return getCooldownRemainingMs(nowMs) > 0;
}

export function recordSubmissionTimestamp(nowMs = Date.now()): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_SUBMIT_TS, String(nowMs));
  } catch {
    // Ignore storage quota / private mode failures cleanly
  }
}
