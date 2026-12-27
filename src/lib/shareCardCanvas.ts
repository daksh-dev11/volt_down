import { getCpoByName } from './constants';
import { formatIstTimestamp } from './time';
import type { ReportWithStatus } from './types';

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export interface WitnessBadgeInfo {
  readonly label: string;
  readonly tone: 'first' | 'repeat';
}

export function getStationWitnessBadge(
  report: Pick<ReportWithStatus, 'id' | 'stationName' | 'cpo' | 'createdAt'>,
  allReports: readonly Pick<ReportWithStatus, 'id' | 'stationName' | 'cpo' | 'createdAt'>[] = [],
): WitnessBadgeInfo {
  const normalizedStation = report.stationName.trim().toLowerCase();
  const rawReportTime = new Date(report.createdAt).getTime();
  const reportTimeMs = Number.isFinite(rawReportTime) ? rawReportTime : Date.now();

  const seenIds = new Set<string>([report.id]);
  let weekCount = 1;
  let prior24hCount = 0;

  for (const candidate of allReports) {
    if (seenIds.has(candidate.id)) continue;
    if (
      candidate.cpo !== report.cpo ||
      candidate.stationName.trim().toLowerCase() !== normalizedStation
    ) {
      continue;
    }

    const candidateMs = new Date(candidate.createdAt).getTime();
    if (!Number.isFinite(candidateMs)) continue;

    seenIds.add(candidate.id);
    if (candidateMs >= reportTimeMs - WEEK_MS && candidateMs <= reportTimeMs) {
      weekCount += 1;
    }
    if (candidateMs >= reportTimeMs - DAY_MS && candidateMs <= reportTimeMs) {
      prior24hCount += 1;
    }
  }

  if (weekCount >= 2) {
    return {
      label: `FLAGGED ${weekCount}x THIS WEEK`,
      tone: 'repeat',
    };
  }

  if (prior24hCount === 0) {
    return {
      label: 'FIRST REPORT TODAY',
      tone: 'first',
    };
  }

  return {
    label: `FLAGGED ${Math.max(2, prior24hCount + 1)}x THIS WEEK`,
    tone: 'repeat',
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapTextTwoLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i] ?? '';
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (lines.length === 0) {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(truncateToWidth(ctx, word, maxWidth));
        current = '';
      }
    } else {
      const remaining = [current, ...words.slice(i)].filter(Boolean).join(' ');
      lines.push(truncateToWidth(ctx, remaining, maxWidth));
      return lines;
    }
  }

  if (current) {
    lines.push(lines.length === 1 ? truncateToWidth(ctx, current, maxWidth) : current);
  }
  return lines.slice(0, 2);
}

function truncateToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  const ellipsis = '…';
  let trimmed = text;
  while (trimmed.length > 0 && ctx.measureText(`${trimmed}${ellipsis}`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1).trimEnd();
  }
  return `${trimmed}${ellipsis}`;
}

async function loadPhotoElement(report: ReportWithStatus): Promise<{
  image: HTMLImageElement;
  cleanup: () => void;
} | null> {
  const blob = report.localPhotoBlob;
  let src: string | null = null;
  let shouldRevoke = false;

  if (blob) {
    src = URL.createObjectURL(blob);
    shouldRevoke = true;
  } else if (report.photoUrl) {
    src = report.photoUrl;
  }

  if (!src) return null;

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      if (!shouldRevoke) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Photo failed to load for share card'));
      img.src = src!;
    });
    return {
      image,
      cleanup: () => {
        if (shouldRevoke && src) {
          URL.revokeObjectURL(src);
        }
      },
    };
  } catch {
    if (shouldRevoke && src) {
      URL.revokeObjectURL(src);
    }
    return null;
  }
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  dx: number,
  dy: number,
  dWidth: number,
  dHeight: number,
): void {
  const srcWidth = image.naturalWidth || image.width;
  const srcHeight = image.naturalHeight || image.height;
  if (srcWidth === 0 || srcHeight === 0) return;

  const srcRatio = srcWidth / srcHeight;
  const dstRatio = dWidth / dHeight;

  let sx = 0;
  let sy = 0;
  let sWidth = srcWidth;
  let sHeight = srcHeight;

  if (srcRatio > dstRatio) {
    sWidth = srcHeight * dstRatio;
    sx = (srcWidth - sWidth) / 2;
  } else {
    sHeight = srcWidth / dstRatio;
    sy = (srcHeight - sHeight) / 2;
  }

  ctx.drawImage(image, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
}

/**
 * Renders the 1080×1350 VoltDown accountability Share Card strictly using
 * Canvas 2D primitives and fillText() (zero HTML/SVG interpolation).
 */
export async function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  report: ReportWithStatus,
  allReports: readonly ReportWithStatus[] = [],
): Promise<string> {
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  const W = SHARE_CARD_WIDTH;
  const H = SHARE_CARD_HEIGHT;
  const pad = 64;

  // High-contrast dark editorial outer frame with red border
  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#DC2626';
  ctx.fillRect(20, 20, W - 40, H - 40);

  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 34, 34, W - 68, H - 68, 28);
  ctx.fill();

  // Top header strip
  ctx.fillStyle = '#0A0A0A';
  drawRoundedRect(ctx, 34, 34, W - 68, 132, 28);
  ctx.fill();
  ctx.fillRect(34, 120, W - 68, 46);

  // Brand mark
  ctx.fillStyle = '#DC2626';
  drawRoundedRect(ctx, pad, 62, 54, 54, 12);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 32px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚡', pad + 11, 90);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 42px system-ui, -apple-system, sans-serif';
  ctx.fillText('VOLTDOWN', pad + 72, 91);

  ctx.fillStyle = '#FCA5A5';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  const subLabel = 'INDIA EV CHARGER ALERT';
  const subWidth = ctx.measureText(subLabel).width;
  ctx.fillText(subLabel, W - pad - subWidth, 91);

  // Angled red CHARGER DOWN stamp (positioned cleanly above station title)
  ctx.save();
  ctx.translate(W - 254, 244);
  ctx.rotate(-0.07);
  drawRoundedRect(ctx, -172, -44, 344, 88, 14);
  ctx.fillStyle = '#FEF2F2';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#DC2626';
  ctx.stroke();
  ctx.fillStyle = '#DC2626';
  ctx.font = '900 37px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHARGER DOWN', 0, 2);
  ctx.restore();

  // CPO tag pill
  const cpoEntry = getCpoByName(report.cpo);
  const cpoDisplay = cpoEntry?.xHandle
    ? `${report.cpo}  ·  ${cpoEntry.xHandle}`
    : report.cpo;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  const cpoMaxWidth = 520;
  const truncatedCpo = truncateToWidth(ctx, cpoDisplay, cpoMaxWidth);
  const cpoPillW = ctx.measureText(truncatedCpo).width + 44;

  ctx.fillStyle = '#0A0A0A';
  drawRoundedRect(ctx, pad, 212, cpoPillW, 56, 28);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(truncatedCpo, pad + 22, 241);

  // Unique-witness / repeat-offender pill badge (drawn strictly via fillText)
  const witnessBadge = getStationWitnessBadge(report, allReports);
  ctx.font = '900 22px system-ui, -apple-system, sans-serif';
  const badgeMaxWidth = 560;
  const badgeText = truncateToWidth(ctx, witnessBadge.label, badgeMaxWidth - 40);
  const badgeW = ctx.measureText(badgeText).width + 40;
  const badgeH = 44;
  const badgeY = 282;

  if (witnessBadge.tone === 'repeat') {
    ctx.fillStyle = '#7F1D1D';
    drawRoundedRect(ctx, pad, badgeY, badgeW, badgeH, 22);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#991B1B';
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
  } else {
    ctx.fillStyle = '#FEF3C7';
    drawRoundedRect(ctx, pad, badgeY, badgeW, badgeH, 22);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#B45309';
    ctx.stroke();
    ctx.fillStyle = '#78350F';
  }
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, pad + 20, badgeY + badgeH / 2 + 1);

  // Station name (up to 2 lines, generous clearance below stamp)
  ctx.fillStyle = '#0A0A0A';
  ctx.font = '900 62px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  const stationLines = wrapTextTwoLines(ctx, report.stationName, W - pad * 2);
  let y = 352;
  for (const line of stationLines) {
    ctx.fillText(line, pad, y);
    y += 74;
  }

  // Divider bar
  y += 18;
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(pad, y, 132, 9);
  y += 38;

  // Failure reasons pills
  ctx.font = '800 27px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  let chipX = pad;
  let chipY = y;
  const chipHeight = 60;
  const chipGap = 16;
  const maxChipRowRight = W - pad;

  for (const reason of report.reasons) {
    const label = truncateToWidth(ctx, reason, maxChipRowRight - pad - 44);
    const chipW = ctx.measureText(label).width + 46;
    if (chipX + chipW > maxChipRowRight && chipX > pad) {
      chipX = pad;
      chipY += chipHeight + chipGap;
    }
    ctx.fillStyle = '#FEE2E2';
    drawRoundedRect(ctx, chipX, chipY, chipW, chipHeight, 16);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#DC2626';
    ctx.stroke();

    ctx.fillStyle = '#991B1B';
    ctx.fillText(label, chipX + 23, chipY + chipHeight / 2 + 1);
    chipX += chipW + chipGap;
  }
  y = chipY + chipHeight + 38;

  // Layout anchors for bottom metadata & footer
  const footerTop = H - 146;
  const metaHeight = 152;
  const metaY = footerTop - metaHeight - 36;
  const availablePhotoHeight = metaY - y - 28;
  const photoFrameHeight = Math.max(180, Math.min(430, availablePhotoHeight));

  const loadedPhoto = await loadPhotoElement(report);
  if (loadedPhoto) {
    try {
      ctx.save();
      drawRoundedRect(ctx, pad, y, W - pad * 2, photoFrameHeight, 22);
      ctx.clip();
      drawImageCover(ctx, loadedPhoto.image, pad, y, W - pad * 2, photoFrameHeight);
      ctx.restore();

      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0A0A0A';
      drawRoundedRect(ctx, pad, y, W - pad * 2, photoFrameHeight, 22);
      ctx.stroke();
    } finally {
      loadedPhoto.cleanup();
    }
  } else {
    // High-contrast accountability panel when no photo is attached
    const panelH = Math.max(160, Math.min(280, availablePhotoHeight));
    const panelY = y + Math.max(0, (availablePhotoHeight - panelH) / 2);

    ctx.fillStyle = '#FEF2F2';
    drawRoundedRect(ctx, pad, panelY, W - pad * 2, panelH, 22);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#DC2626';
    ctx.stroke();

    ctx.textBaseline = 'top';
    if (report.description && report.description.trim().length > 0) {
      ctx.fillStyle = '#991B1B';
      ctx.font = '800 22px system-ui, -apple-system, sans-serif';
      ctx.fillText('DRIVER NOTE', pad + 32, panelY + 30);

      ctx.fillStyle = '#0A0A0A';
      ctx.font = '700 32px system-ui, -apple-system, sans-serif';
      const noteLines = wrapTextTwoLines(ctx, report.description.trim(), W - pad * 2 - 64);
      let ny = panelY + 72;
      for (const line of noteLines) {
        ctx.fillText(line, pad + 32, ny);
        ny += 46;
      }
    } else {
      ctx.fillStyle = '#991B1B';
      ctx.font = '800 22px system-ui, -apple-system, sans-serif';
      ctx.fillText('PUBLIC OUTAGE RECORD', pad + 32, panelY + 36);

      ctx.fillStyle = '#0A0A0A';
      ctx.font = '900 34px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `GPS: ${report.latitude.toFixed(4)}° N, ${report.longitude.toFixed(4)}° E`,
        pad + 32,
        panelY + 78,
      );

      ctx.fillStyle = '#525252';
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        'Verified by driver on site · Needs operator attention',
        pad + 32,
        panelY + 132,
      );
    }
  }

  // Metadata card (Vehicle + IST Timestamp) anchored cleanly above footer
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, pad, metaY, W - pad * 2, metaHeight, 20);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0A0A0A';
  ctx.stroke();

  // Vehicle column
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#475569';
  ctx.font = '800 21px system-ui, -apple-system, sans-serif';
  ctx.fillText('REPORTED BY VEHICLE', pad + 28, metaY + 24);

  ctx.fillStyle = '#0A0A0A';
  ctx.font = '900 30px system-ui, -apple-system, sans-serif';
  const vehicleDisplay = truncateToWidth(ctx, report.vehicleModel, 420);
  ctx.fillText(vehicleDisplay, pad + 28, metaY + 58);

  // Vertical divider
  const midX = W / 2 + 10;
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(midX - 18, metaY + 24, 3, metaHeight - 48);

  // Timestamp column
  ctx.fillStyle = '#475569';
  ctx.font = '800 21px system-ui, -apple-system, sans-serif';
  ctx.fillText('TIMESTAMP (IST)', midX + 10, metaY + 24);

  ctx.fillStyle = '#0A0A0A';
  ctx.font = '900 28px system-ui, -apple-system, sans-serif';
  const istLabel = truncateToWidth(ctx, formatIstTimestamp(report.createdAt), 420);
  ctx.fillText(istLabel, midX + 10, metaY + 60);

  // Footer watermark bar
  ctx.fillStyle = '#0A0A0A';
  drawRoundedRect(ctx, 34, footerTop, W - 68, H - 34 - footerTop, 28);
  ctx.fill();
  ctx.fillRect(34, footerTop, W - 68, 36);

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.font = '900 30px system-ui, -apple-system, sans-serif';
  ctx.fillText('Reported via VoltDown', pad, footerTop + (H - 34 - footerTop) / 2);

  ctx.fillStyle = '#FCA5A5';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  const tag = '#EVIndia  ·  #VoltDown';
  const tagW = ctx.measureText(tag).width;
  ctx.fillText(tag, W - pad - tagW, footerTop + (H - 34 - footerTop) / 2);

  return canvas.toDataURL('image/png');
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), 'image/png');
  });
  if (!blob) {
    throw new Error('Failed to export Share Card as PNG.');
  }
  return blob;
}
