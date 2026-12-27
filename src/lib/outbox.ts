import { get, set } from 'idb-keyval';
import { IDB_KEYS } from './constants';
import type {
  AllowedPhotoMimeType,
  PendingConfirmation,
  PendingReport,
  ReportRecord,
} from './types';

export type InsertResult =
  | { ok: true }
  | { ok: false; code?: string; message: string };

export interface OutboxTransport {
  uploadPhoto: (reportId: string, blob: Blob, mimeType: AllowedPhotoMimeType) => Promise<string>;
  insertReport: (report: PendingReport, photoUrl: string | null) => Promise<InsertResult>;
  insertConfirmation: (confirmation: PendingConfirmation) => Promise<InsertResult>;
}

export interface DrainResult {
  skippedDueToMutex: boolean;
  syncedReportIds: string[];
  failedReportIds: string[];
  syncedConfirmationIds: string[];
  failedConfirmationIds: string[];
}

let isDraining = false;

export async function getPendingReports(): Promise<PendingReport[]> {
  const stored = await get<PendingReport[]>(IDB_KEYS.PENDING_REPORTS);
  return Array.isArray(stored) ? stored : [];
}

export async function getPendingConfirmations(): Promise<PendingConfirmation[]> {
  const stored = await get<PendingConfirmation[]>(IDB_KEYS.PENDING_CONFIRMATIONS);
  return Array.isArray(stored) ? stored : [];
}

export async function enqueueReport(report: PendingReport): Promise<PendingReport[]> {
  const current = await getPendingReports();
  const deduped = current.filter((item) => item.id !== report.id);
  const next = [report, ...deduped];
  await set(IDB_KEYS.PENDING_REPORTS, next);
  return next;
}

export async function enqueueConfirmation(
  confirmation: PendingConfirmation,
): Promise<PendingConfirmation[]> {
  const current = await getPendingConfirmations();
  const deduped = current.filter((item) => item.id !== confirmation.id);
  const next = [...deduped, confirmation];
  await set(IDB_KEYS.PENDING_CONFIRMATIONS, next);
  return next;
}

export async function saveCachedReports(reports: ReportRecord[]): Promise<void> {
  await set(IDB_KEYS.CACHED_REPORTS, reports);
}

export async function getCachedReports(): Promise<ReportRecord[]> {
  const stored = await get<ReportRecord[]>(IDB_KEYS.CACHED_REPORTS);
  return Array.isArray(stored) ? stored : [];
}

export async function drainOutbox(transport: OutboxTransport): Promise<DrainResult> {
  if (isDraining) {
    return {
      skippedDueToMutex: true,
      syncedReportIds: [],
      failedReportIds: [],
      syncedConfirmationIds: [],
      failedConfirmationIds: [],
    };
  }

  isDraining = true;
  const syncedReportIds: string[] = [];
  const failedReportIds: string[] = [];
  const syncedConfirmationIds: string[] = [];
  const failedConfirmationIds: string[] = [];

  try {
    const reports = await getPendingReports();
    const remainingReports: PendingReport[] = [];

    for (const report of reports) {
      try {
        let photoUrl = report.photoUrl;
        if (report.photoBlob && !photoUrl) {
          const mimeType: AllowedPhotoMimeType = report.photoMimeType ?? 'image/webp';
          photoUrl = await transport.uploadPhoto(report.id, report.photoBlob, mimeType);
        }

        const insertResult = await transport.insertReport(report, photoUrl);
        if (insertResult.ok || insertResult.code === '23505') {
          syncedReportIds.push(report.id);
        } else {
          failedReportIds.push(report.id);
          remainingReports.push({
            ...report,
            photoUrl,
            syncAttempts: report.syncAttempts + 1,
          });
        }
      } catch {
        failedReportIds.push(report.id);
        remainingReports.push({
          ...report,
          syncAttempts: report.syncAttempts + 1,
        });
      }
    }

    await set(IDB_KEYS.PENDING_REPORTS, remainingReports);

    const confirmations = await getPendingConfirmations();
    const remainingConfirmations: PendingConfirmation[] = [];

    for (const confirmation of confirmations) {
      try {
        const result = await transport.insertConfirmation(confirmation);
        if (result.ok || result.code === '23505') {
          syncedConfirmationIds.push(confirmation.id);
        } else {
          failedConfirmationIds.push(confirmation.id);
          remainingConfirmations.push(confirmation);
        }
      } catch {
        failedConfirmationIds.push(confirmation.id);
        remainingConfirmations.push(confirmation);
      }
    }

    await set(IDB_KEYS.PENDING_CONFIRMATIONS, remainingConfirmations);

    return {
      skippedDueToMutex: false,
      syncedReportIds,
      failedReportIds,
      syncedConfirmationIds,
      failedConfirmationIds,
    };
  } finally {
    isDraining = false;
  }
}
