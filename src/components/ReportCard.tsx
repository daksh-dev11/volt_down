import { CheckCircle2, Clock, CloudOff, Car } from 'lucide-react';
import { useBlobObjectUrl } from '../hooks/useBlobObjectUrl';
import { getCpoByName, OFFLINE_SYNC_BADGE_TEXT } from '../lib/constants';
import { formatConfirmationStatus, formatRelativeTime } from '../lib/time';
import type { ReportWithStatus } from '../lib/types';

interface ReportCardProps {
  report: ReportWithStatus;
  onConfirmWorking: (reportId: string) => void;
  isConfirmed?: boolean;
  compact?: boolean;
}

export function ReportCard({
  report,
  onConfirmWorking,
  isConfirmed = false,
  compact = false,
}: ReportCardProps) {
  const localPhotoUrl = useBlobObjectUrl(report.localPhotoBlob);
  const photoSrc = localPhotoUrl ?? report.photoUrl;
  const cpoEntry = getCpoByName(report.cpo);
  const statusLine = formatConfirmationStatus(report);
  const hasConfirmations = report.confirmationCount >= 1 && report.lastConfirmedAt !== null;

  return (
    <article className="rounded-2xl border-2 border-neutral-900 bg-white p-3.5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-full bg-neutral-950 px-2.5 py-0.5 text-xs font-bold text-white">
              {report.cpo}
              {cpoEntry?.xHandle ? ` · ${cpoEntry.xHandle}` : ''}
            </span>
            {report.isPendingSync && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-700 bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                <CloudOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {OFFLINE_SYNC_BADGE_TEXT}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 break-words text-base font-extrabold leading-snug text-neutral-950">
            {report.stationName}
          </h3>
        </div>

        {photoSrc && (
          <img
            src={photoSrc}
            alt={`Photo of ${report.stationName}`}
            className="h-16 w-16 shrink-0 rounded-xl border border-neutral-300 object-cover"
          />
        )}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {report.reasons.map((reason) => (
          <span
            key={reason}
            className="inline-flex items-center rounded-lg border border-red-700 bg-red-50 px-2 py-0.5 text-xs font-bold text-red-900"
          >
            {reason}
          </span>
        ))}
      </div>

      {!compact && report.description && (
        <p className="mt-2 break-words text-sm leading-snug text-neutral-800">
          {report.description}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-neutral-700">
        <span className="inline-flex items-center gap-1">
          <Car className="h-3.5 w-3.5 shrink-0 text-neutral-900" aria-hidden="true" />
          {report.vehicleModel}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5 shrink-0 text-neutral-900" aria-hidden="true" />
          {statusLine}
        </span>
      </div>

      {hasConfirmations && (
        <p className="mt-1 text-xs font-medium text-neutral-600">
          Last reported {formatRelativeTime(report.createdAt)}
        </p>
      )}

      <div className="mt-3">
        <button
          type="button"
          disabled={isConfirmed}
          onClick={() => {
            if (!isConfirmed) {
              onConfirmWorking(report.id);
            }
          }}
          className={
            isConfirmed
              ? 'inline-flex min-h-12 min-w-12 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border-2 border-emerald-800 bg-emerald-100 px-4 text-sm font-extrabold text-emerald-950'
              : 'inline-flex min-h-12 min-w-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 text-sm font-extrabold text-white transition-colors hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950'
          }
        >
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          {isConfirmed ? 'Confirmed Working' : "It's Working Now"}
        </button>
      </div>
    </article>
  );
}
