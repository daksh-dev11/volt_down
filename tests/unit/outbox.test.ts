import { beforeEach, describe, expect, it, vi } from 'vitest';
import { del } from 'idb-keyval';
import { IDB_KEYS } from '../../src/lib/constants';
import {
  drainOutbox,
  enqueueConfirmation,
  enqueueReport,
  getPendingConfirmations,
  getPendingReports,
  type OutboxTransport,
} from '../../src/lib/outbox';
import type { PendingConfirmation, PendingReport } from '../../src/lib/types';

function makeReport(id: string, withPhoto = false): PendingReport {
  return {
    id,
    stationName: 'Indiranagar Fast Hub',
    cpo: 'Statiq',
    reasons: ['Screen Dead'],
    vehicleModel: 'MG ZS EV',
    description: 'Black screen',
    latitude: 12.9716,
    longitude: 77.5946,
    photoBlob: withPhoto ? new Blob([new Uint8Array(1024)], { type: 'image/webp' }) : null,
    photoMimeType: withPhoto ? 'image/webp' : null,
    photoUrl: null,
    createdAt: '2026-12-27T13:35:00.000Z',
    syncAttempts: 0,
  };
}

function makeConfirmation(id: string, reportId: string): PendingConfirmation {
  return {
    id,
    reportId,
    createdAt: '2026-12-27T13:40:00.000Z',
  };
}

describe('IndexedDB outbox queue & idempotent drain', () => {
  beforeEach(async () => {
    await del(IDB_KEYS.PENDING_REPORTS);
    await del(IDB_KEYS.PENDING_CONFIRMATIONS);
    await del(IDB_KEYS.CACHED_REPORTS);
  });

  it('persists queued reports and confirmations under locked IDB keys', async () => {
    await enqueueReport(makeReport('rep-1', true));
    await enqueueConfirmation(makeConfirmation('conf-1', 'rep-1'));

    expect(await getPendingReports()).toHaveLength(1);
    expect(await getPendingConfirmations()).toHaveLength(1);
  });

  it('uploads photo, inserts report and confirmation, and clears queue on success', async () => {
    await enqueueReport(makeReport('rep-2', true));
    await enqueueConfirmation(makeConfirmation('conf-2', 'rep-2'));

    const transport: OutboxTransport = {
      uploadPhoto: vi.fn(async () => 'https://example.supabase.co/storage/v1/object/public/charger-photos/rep-2.webp'),
      insertReport: vi.fn(async () => ({ ok: true as const })),
      insertConfirmation: vi.fn(async () => ({ ok: true as const })),
    };

    const result = await drainOutbox(transport);
    expect(result.syncedReportIds).toEqual(['rep-2']);
    expect(result.syncedConfirmationIds).toEqual(['conf-2']);
    expect(transport.uploadPhoto).toHaveBeenCalledTimes(1);
    expect(transport.insertReport).toHaveBeenCalledTimes(1);
    expect(transport.insertConfirmation).toHaveBeenCalledTimes(1);
    expect(await getPendingReports()).toHaveLength(0);
    expect(await getPendingConfirmations()).toHaveLength(0);
  });

  it('treats Postgres 23505 duplicate UUID as already synced (idempotent)', async () => {
    await enqueueReport(makeReport('rep-dup'));
    await enqueueConfirmation(makeConfirmation('conf-dup', 'rep-dup'));

    const transport: OutboxTransport = {
      uploadPhoto: vi.fn(async () => ''),
      insertReport: vi.fn(async () => ({ ok: false as const, code: '23505', message: 'duplicate' })),
      insertConfirmation: vi.fn(async () => ({
        ok: false as const,
        code: '23505',
        message: 'duplicate',
      })),
    };

    const result = await drainOutbox(transport);
    expect(result.syncedReportIds).toEqual(['rep-dup']);
    expect(result.syncedConfirmationIds).toEqual(['conf-dup']);
    expect(await getPendingReports()).toHaveLength(0);
    expect(await getPendingConfirmations()).toHaveLength(0);
  });

  it('retains failed transient items in queue without dropping data', async () => {
    await enqueueReport(makeReport('rep-fail'));

    const transport: OutboxTransport = {
      uploadPhoto: vi.fn(async () => ''),
      insertReport: vi.fn(async () => ({ ok: false as const, message: 'Network timeout' })),
      insertConfirmation: vi.fn(async () => ({ ok: true as const })),
    };

    const result = await drainOutbox(transport);
    expect(result.syncedReportIds).toEqual([]);
    expect(result.failedReportIds).toEqual(['rep-fail']);
    const remaining = await getPendingReports();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.syncAttempts).toBe(1);
  });

  it('guards concurrent drain calls with an in-memory mutex', async () => {
    await enqueueReport(makeReport('rep-mutex'));

    let resolveInsert!: () => void;
    const insertReport = vi.fn(
      () =>
        new Promise<{ ok: true }>((resolve) => {
          resolveInsert = () => resolve({ ok: true });
        }),
    );

    const transport: OutboxTransport = {
      uploadPhoto: vi.fn(async () => ''),
      insertReport,
      insertConfirmation: vi.fn(async () => ({ ok: true as const })),
    };

    const first = drainOutbox(transport);
    const second = drainOutbox(transport);

    // Wait briefly for first drain to enter insertReport
    await new Promise((r) => setTimeout(r, 20));
    expect(insertReport).toHaveBeenCalledTimes(1);

    resolveInsert();
    const [r1, r2] = await Promise.all([first, second]);
    expect(r1.syncedReportIds).toEqual(['rep-mutex']);
    expect(r2.skippedDueToMutex).toBe(true);
  });
});
