import { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, WifiOff, X, Zap } from 'lucide-react';
import { ChargerMap } from './ChargerMap';
import { ReportCard } from './ReportCard';
import type { ReportWithStatus } from '../lib/types';

interface HomeScreenProps {
  reports: ReportWithStatus[];
  confirmedReportIds: ReadonlySet<string>;
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  focusCoords: { latitude: number; longitude: number } | null;
  onOpenReport: () => void;
  onConfirmWorking: (reportId: string) => void;
}

export function HomeScreen({
  reports,
  confirmedReportIds,
  isOnline,
  isSyncing,
  pendingCount,
  focusCoords,
  onOpenReport,
  onConfirmWorking,
}: HomeScreenProps) {
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [feedExpanded, setFeedExpanded] = useState(false);

  const selectedReport = selectedReportId
    ? reports.find((item) => item.id === selectedReportId) ?? null
    : null;

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-slate-100">
      {/* Top Bar */}
      <header className="z-20 flex shrink-0 items-center justify-between border-b-2 border-neutral-950 bg-neutral-950 px-4 py-2.5 text-white">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-600">
            <Zap className="h-5 w-5 text-white" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-base font-black tracking-tight text-white">VoltDown</h1>
            <p className="truncate text-[11px] font-semibold text-neutral-300">
              India EV Broken Chargers
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!isOnline && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2.5 py-1 text-[11px] font-extrabold text-neutral-950">
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              Offline
            </span>
          )}
          {isOnline && isSyncing && (
            <span className="inline-flex items-center rounded-full bg-amber-200 px-2.5 py-1 text-[11px] font-extrabold text-neutral-950">
              Syncing…
            </span>
          )}
          {isOnline && !isSyncing && pendingCount > 0 && (
            <span className="inline-flex items-center rounded-full bg-amber-200 px-2.5 py-1 text-[11px] font-extrabold text-neutral-950">
              {pendingCount} queued
            </span>
          )}
        </div>
      </header>

      {/* Map Surface */}
      <main className="relative min-h-0 flex-1">
        <ChargerMap
          reports={reports}
          selectedReportId={selectedReportId}
          onSelectReport={(id) => {
            setSelectedReportId(id);
            setFeedExpanded(false);
          }}
          focusCoords={focusCoords}
        />

        {/* Pin preview card */}
        {selectedReport && (
          <div className="absolute inset-x-3 bottom-3 z-20 mx-auto max-w-md">
            <div className="relative">
              <button
                type="button"
                aria-label="Close charger preview"
                onClick={() => setSelectedReportId(null)}
                className="absolute -top-3 -right-2 z-10 inline-flex min-h-12 min-w-12 items-center justify-center rounded-full border-2 border-neutral-950 bg-white text-neutral-950 shadow-md"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
              <ReportCard
                report={selectedReport}
                isConfirmed={confirmedReportIds.has(selectedReport.id)}
                onConfirmWorking={onConfirmWorking}
                compact
              />
            </div>
          </div>
        )}
      </main>

      {/* Live Feed Drawer / Sheet */}
      <section
        aria-label="Live broken charger feed"
        className="z-20 shrink-0 border-t-2 border-neutral-950 bg-slate-50 shadow-[0_-4px_20px_rgba(10,10,10,0.14)]"
      >
        <div className="mx-auto max-w-lg px-3 pt-1">
          <button
            type="button"
            onClick={() => setFeedExpanded((prev) => !prev)}
            aria-expanded={feedExpanded}
            className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-2 text-left text-sm font-extrabold text-neutral-950"
          >
            <span>
              Live Feed{' '}
              <span className="ml-1 inline-flex items-center rounded-full bg-red-700 px-2 py-0.5 text-xs font-extrabold text-white">
                {reports.length}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-neutral-700">
              {feedExpanded ? 'Collapse' : 'View all'}
              {feedExpanded ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
          </button>
        </div>

        <div
          className={
            feedExpanded
              ? 'mx-auto max-h-[52dvh] max-w-lg overflow-y-auto px-3 pb-24'
              : 'mx-auto max-h-[230px] max-w-lg overflow-y-auto px-3 pb-24'
          }
        >
          {reports.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-neutral-400 bg-white p-4 text-center">
              <p className="text-sm font-bold text-neutral-900">
                No dead chargers reported yet.
              </p>
              <p className="mt-1 text-xs font-medium text-neutral-700">
                Found a broken EV charger? Report it in 10 seconds to warn other drivers.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {(feedExpanded ? reports : reports.slice(0, 1)).map((report) => (
                <ReportCard
                  key={report.id}
                  report={report}
                  isConfirmed={confirmedReportIds.has(report.id)}
                  onConfirmWorking={onConfirmWorking}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Fixed Thumb-Zone Primary FAB */}
      <button
        type="button"
        onClick={onOpenReport}
        className="safe-bottom fixed right-4 bottom-4 z-30 inline-flex min-h-[52px] min-w-12 items-center gap-2 rounded-full border-2 border-neutral-950 bg-red-700 px-5 py-3 text-sm font-black text-white shadow-[0_6px_18px_rgba(10,10,10,0.35)] transition-transform hover:bg-red-800 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
      >
        <Plus className="h-5 w-5 shrink-0 stroke-[3]" aria-hidden="true" />
        Report Dead Charger
      </button>
    </div>
  );
}
