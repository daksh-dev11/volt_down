import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCircle2, CloudOff, Copy, ExternalLink, Share2 } from 'lucide-react';
import { getCpoByName, OFFLINE_SYNC_BADGE_TEXT, SYNCED_BADGE_TEXT } from '../lib/constants';
import {
  buildShareCardFilename,
  buildTweetIntentUrl,
  buildWhatsAppAlertText,
  buildXCalloutText,
} from '../lib/share';
import {
  canvasToPngBlob,
  renderShareCardToCanvas,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
} from '../lib/shareCardCanvas';
import { formatIstTimestamp } from '../lib/time';
import type { ReportWithStatus } from '../lib/types';

interface ShareCardScreenProps {
  report: ReportWithStatus;
  allReports?: readonly ReportWithStatus[];
  onBackToHome: () => void;
}

type CopyTarget = 'x' | 'whatsapp' | null;
type ShareStatus = { message: string; tone: 'success' | 'error' } | null;

function dataUrlToBlob(url: string): Blob {
  const [header, base64] = url.split(',');
  if (!header || !base64) {
    throw new Error('Invalid PNG data URL');
  }
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mime = mimeMatch?.[1] ?? 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

async function writeToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export function ShareCardScreen({
  report,
  allReports = [],
  onBackToHome,
}: ShareCardScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<ShareStatus>(null);
  const [copiedTarget, setCopiedTarget] = useState<CopyTarget>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  const shareInput = {
    stationName: report.stationName,
    cpo: report.cpo,
    reasons: report.reasons,
    vehicleModel: report.vehicleModel,
    createdAt: report.createdAt,
  };

  const cpoEntry = getCpoByName(report.cpo);
  const tweetUrl = buildTweetIntentUrl(shareInput);
  const istTimestamp = formatIstTimestamp(report.createdAt);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;

    void renderShareCardToCanvas(canvas, report, allReports).then((url) => {
      if (active) {
        setDataUrl(url);
      }
    });

    return () => {
      active = false;
    };
  }, [report, allReports]);

  const handleCopy = async (target: 'x' | 'whatsapp') => {
    const text =
      target === 'x' ? buildXCalloutText(shareInput) : buildWhatsAppAlertText(shareInput);
    setCopyError(null);
    const ok = await writeToClipboard(text);
    if (!ok) {
      setCopiedTarget(null);
      setCopyError('Could not copy automatically. Please copy from X or share card.');
      return;
    }

    setCopiedTarget(target);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedTarget(null);
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleShareOrDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      setShareStatus({
        message: 'Share failed — right-click the card image above to save',
        tone: 'error',
      });
      return;
    }

    setShareStatus(null);
    const filename = buildShareCardFilename(report.stationName, report.createdAt) || 'voltdown-charger-down.png';

    let blob: Blob;
    try {
      blob = await canvasToPngBlob(canvas);
    } catch {
      try {
        blob = dataUrlToBlob(dataUrl ?? canvas.toDataURL('image/png'));
      } catch {
        setShareStatus({
          message: 'Share failed — right-click the card image above to save',
          tone: 'error',
        });
        return;
      }
    }

    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };

    if (typeof nav.canShare === 'function' && typeof nav.share === 'function') {
      try {
        const file = new File([blob], filename, { type: 'image/png' });
        if (nav.canShare({ files: [file] })) {
          await nav.share({
            files: [file],
            title: 'VoltDown: Charger Down',
            text: `CHARGER DOWN at ${report.stationName} (${report.cpo}). #VoltDown #EVIndia`,
          });
          setShareStatus({ message: 'Shared successfully.', tone: 'success' });
          return;
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Fall through to reliable PNG blob download fallback (e.g., Brave desktop)
      }
    }

    // Immediate PNG download fallback
    try {
      triggerBlobDownload(blob, filename);
      setShareStatus({ message: 'PNG downloaded!', tone: 'success' });
    } catch {
      setShareStatus({
        message: 'Share failed — right-click the card image above to save',
        tone: 'error',
      });
    }
  };

  return (
    <div className="flex min-h-[100dvh] w-full flex-col bg-slate-50">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b-2 border-neutral-950 bg-neutral-950 px-3 py-2 text-white">
        <button
          type="button"
          onClick={onBackToHome}
          aria-label="Return to home map"
          className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl text-white hover:bg-neutral-800"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <h1 className="text-base font-black text-white">Share Accountability Card</h1>
        <div className="w-12" aria-hidden="true" />
      </header>

      <main className="safe-bottom mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 px-4 py-4">
        {/* Sync status pill */}
        <div className="flex justify-center">
          {report.isPendingSync ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-amber-700 bg-amber-100 px-3.5 py-1.5 text-xs font-extrabold text-amber-950">
              <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              {OFFLINE_SYNC_BADGE_TEXT}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-emerald-800 bg-emerald-100 px-3.5 py-1.5 text-xs font-extrabold text-emerald-950">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {SYNCED_BADGE_TEXT}
            </span>
          )}
        </div>

        {/* Rendered 1080×1350 Share Card Canvas + PNG Preview */}
        <div className="relative mx-auto w-full max-w-[360px] overflow-hidden rounded-2xl border-2 border-neutral-950 bg-neutral-950 shadow-lg">
          <canvas
            ref={canvasRef}
            width={SHARE_CARD_WIDTH}
            height={SHARE_CARD_HEIGHT}
            className="block h-auto w-full"
            aria-label={`Generated PNG share card for ${report.stationName}`}
          />
          {dataUrl && (
            <img
              src={dataUrl}
              alt={`CHARGER DOWN share card for ${report.stationName}`}
              className="absolute inset-0 h-full w-full object-contain"
            />
          )}
        </div>

        {/* Accessible text summary of card details */}
        <section className="rounded-2xl border-2 border-neutral-900 bg-white p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex rounded-md border border-red-700 bg-red-50 px-2 py-0.5 font-black text-red-800">
              CHARGER DOWN
            </span>
            <span className="font-bold text-neutral-700">Reported via VoltDown</span>
          </div>
          <p className="mt-2 text-sm font-black text-neutral-950">{report.stationName}</p>
          <p className="mt-0.5 font-bold text-neutral-800">
            {report.cpo}
            {cpoEntry?.xHandle ? ` (${cpoEntry.xHandle})` : ''}
          </p>
          <p className="mt-1 font-semibold text-neutral-700">
            {report.reasons.join(' · ')}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-bold text-neutral-900">
            <span>{report.vehicleModel}</span>
            <span>{istTimestamp}</span>
          </div>
        </section>

        {/* Primary Share Actions */}
        <div className="space-y-2.5">
          <a
            href={tweetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-neutral-950 bg-neutral-950 px-4 text-sm font-black text-white transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            <ExternalLink className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            Post to X
          </a>

          <button
            type="button"
            onClick={() => void handleShareOrDownload()}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-neutral-950 bg-red-700 px-4 text-sm font-black text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
          >
            <Share2 className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            Share / Download Card
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopy('x')}
              className="inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-xl border-2 border-neutral-900 bg-slate-100 px-2.5 text-xs font-extrabold text-neutral-950 transition-colors hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
            >
              {copiedTarget === 'x' ? (
                <>
                  <Check className="h-4 w-4 shrink-0 text-emerald-800" aria-hidden="true" />
                  <span className="text-emerald-900">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Copy X Callout</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleCopy('whatsapp')}
              className="inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-xl border-2 border-neutral-900 bg-slate-100 px-2.5 text-xs font-extrabold text-neutral-950 transition-colors hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
            >
              {copiedTarget === 'whatsapp' ? (
                <>
                  <Check className="h-4 w-4 shrink-0 text-emerald-800" aria-hidden="true" />
                  <span className="text-emerald-900">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Copy WhatsApp Alert</span>
                </>
              )}
            </button>
          </div>

          {copyError && (
            <p role="alert" className="text-center text-xs font-bold text-red-800">
              {copyError}
            </p>
          )}

          {shareStatus && (
            <p
              role={shareStatus.tone === 'error' ? 'alert' : 'status'}
              aria-live="polite"
              className={`text-center text-xs font-bold ${
                shareStatus.tone === 'error' ? 'text-red-800' : 'text-emerald-800'
              }`}
            >
              {shareStatus.message}
            </p>
          )}

          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-neutral-900 bg-white px-4 text-sm font-extrabold text-neutral-950 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
          >
            Back to Map &amp; Feed
          </button>
        </div>
      </main>
    </div>
  );
}
