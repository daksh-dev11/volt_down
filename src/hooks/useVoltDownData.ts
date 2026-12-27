import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadConfirmedReportIds, saveConfirmedReportId } from '../lib/confirmedReports';
import {
  drainOutbox,
  enqueueConfirmation,
  enqueueReport,
  getCachedReports,
  getPendingConfirmations,
  getPendingReports,
  saveCachedReports,
} from '../lib/outbox';
import { createSupabaseTransport, fetchRemoteReports } from '../lib/supabase';
import type {
  PendingConfirmation,
  PendingReport,
  ReportRecord,
  ReportWithStatus,
} from '../lib/types';

function mergeReports(
  baseReports: ReportRecord[],
  pendingReports: PendingReport[],
  pendingConfirmations: PendingConfirmation[],
): ReportWithStatus[] {
  const confByReport = new Map<string, { count: number; latest: string }>();
  for (const conf of pendingConfirmations) {
    const existing = confByReport.get(conf.reportId);
    if (!existing) {
      confByReport.set(conf.reportId, { count: 1, latest: conf.createdAt });
    } else {
      existing.count += 1;
      if (conf.createdAt > existing.latest) {
        existing.latest = conf.createdAt;
      }
    }
  }

  const byId = new Map<string, ReportWithStatus>();

  for (const report of baseReports) {
    const extraConf = confByReport.get(report.id);
    const totalCount = report.confirmationCount + (extraConf?.count ?? 0);
    let lastConfirmedAt = report.lastConfirmedAt;
    if (extraConf && (!lastConfirmedAt || extraConf.latest > lastConfirmedAt)) {
      lastConfirmedAt = extraConf.latest;
    }

    byId.set(report.id, {
      ...report,
      confirmationCount: totalCount,
      lastConfirmedAt,
      isPendingSync: false,
      localPhotoBlob: null,
    });
  }

  for (const pending of pendingReports) {
    const extraConf = confByReport.get(pending.id);
    byId.set(pending.id, {
      id: pending.id,
      stationName: pending.stationName,
      cpo: pending.cpo,
      reasons: pending.reasons,
      vehicleModel: pending.vehicleModel,
      description: pending.description,
      latitude: pending.latitude,
      longitude: pending.longitude,
      photoUrl: pending.photoUrl,
      createdAt: pending.createdAt,
      confirmationCount: extraConf?.count ?? 0,
      lastConfirmedAt: extraConf?.latest ?? null,
      isPendingSync: true,
      localPhotoBlob: pending.photoBlob,
    });
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function useVoltDownData() {
  const [baseReports, setBaseReports] = useState<ReportRecord[]>([]);
  const [pendingReports, setPendingReports] = useState<PendingReport[]>([]);
  const [pendingConfirmations, setPendingConfirmations] = useState<PendingConfirmation[]>([]);
  const [confirmedReportIds, setConfirmedReportIds] = useState<Set<string>>(() =>
    loadConfirmedReportIds(),
  );
  const confirmedReportIdsRef = useRef<Set<string>>(confirmedReportIds);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const transportRef = useRef(createSupabaseTransport());

  const refreshFromRemote = useCallback(async () => {
    const transport = transportRef.current;
    if (!transport || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }
    const remote = await fetchRemoteReports();
    if (remote) {
      setBaseReports(remote);
      await saveCachedReports(remote);
    }
  }, []);

  const runDrain = useCallback(async () => {
    const transport = transportRef.current;
    if (!transport || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }

    setIsSyncing(true);
    try {
      const result = await drainOutbox(transport);
      if (!result.skippedDueToMutex) {
        const [nextPendingReports, nextPendingConfirmations] = await Promise.all([
          getPendingReports(),
          getPendingConfirmations(),
        ]);
        setPendingReports(nextPendingReports);
        setPendingConfirmations(nextPendingConfirmations);

        if (
          result.syncedReportIds.length > 0 ||
          result.syncedConfirmationIds.length > 0
        ) {
          await refreshFromRemote();
        }
      }
    } finally {
      setIsSyncing(false);
    }
  }, [refreshFromRemote]);

  // Initial hydration + drain on mount
  useEffect(() => {
    let active = true;

    async function hydrate() {
      const [cached, queuedReports, queuedConfirmations] = await Promise.all([
        getCachedReports(),
        getPendingReports(),
        getPendingConfirmations(),
      ]);

      if (!active) return;
      setBaseReports(cached);
      setPendingReports(queuedReports);
      setPendingConfirmations(queuedConfirmations);
      setIsHydrated(true);

      if (navigator.onLine) {
        await runDrain();
        await refreshFromRemote();
      }
    }

    void hydrate();
    return () => {
      active = false;
    };
  }, [refreshFromRemote, runDrain]);

  // Drain on window online event
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void runDrain().then(() => refreshFromRemote());
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshFromRemote, runDrain]);

  const submitReport = useCallback(
    async (report: PendingReport): Promise<ReportWithStatus> => {
      const nextPending = await enqueueReport(report);
      setPendingReports(nextPending);

      const optimistic: ReportWithStatus = {
        id: report.id,
        stationName: report.stationName,
        cpo: report.cpo,
        reasons: report.reasons,
        vehicleModel: report.vehicleModel,
        description: report.description,
        latitude: report.latitude,
        longitude: report.longitude,
        photoUrl: report.photoUrl,
        createdAt: report.createdAt,
        confirmationCount: 0,
        lastConfirmedAt: null,
        isPendingSync: true,
        localPhotoBlob: report.photoBlob,
      };

      if (navigator.onLine && transportRef.current) {
        void runDrain();
      }

      return optimistic;
    },
    [runDrain],
  );

  const confirmWorking = useCallback(
    async (reportId: string): Promise<void> => {
      if (confirmedReportIdsRef.current.has(reportId) || loadConfirmedReportIds().has(reportId)) {
        return;
      }

      const nextConfirmed = saveConfirmedReportId(reportId);
      confirmedReportIdsRef.current = nextConfirmed;
      setConfirmedReportIds(nextConfirmed);

      const confirmation: PendingConfirmation = {
        id: crypto.randomUUID(),
        reportId,
        createdAt: new Date().toISOString(),
      };
      const nextConfirmations = await enqueueConfirmation(confirmation);
      setPendingConfirmations(nextConfirmations);

      if (navigator.onLine && transportRef.current) {
        void runDrain();
      }
    },
    [runDrain],
  );

  const reports = useMemo(
    () => mergeReports(baseReports, pendingReports, pendingConfirmations),
    [baseReports, pendingReports, pendingConfirmations],
  );

  return {
    reports,
    confirmedReportIds,
    isOnline,
    isSyncing,
    isHydrated,
    pendingCount: pendingReports.length,
    submitReport,
    confirmWorking,
  };
}
