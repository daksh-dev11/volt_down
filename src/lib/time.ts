function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatRelativeTime(isoOrDate: string | Date, nowMs = Date.now()): string {
  const targetMs = toDate(isoOrDate).getTime();
  const diffMs = Math.max(0, nowMs - targetMs);
  const diffMinutes = Math.floor(diffMs / 60_000);

  if (diffMinutes < 60) {
    const mins = Math.max(1, diffMinutes);
    return mins === 1 ? '1 min ago' : `${mins} mins ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? '1 hr ago' : `${diffHours} hrs ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  return diffDays === 1 ? '1 day ago' : `${diffDays} days ago`;
}

export function formatIstTimestamp(isoOrDate: string | Date): string {
  const date = toDate(isoOrDate);
  const datePart = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);

  const timePart = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  })
    .format(date)
    .toUpperCase();

  return `${datePart}, ${timePart} IST`;
}

export function formatConfirmationStatus(
  report: {
    createdAt: string;
    confirmationCount: number;
    lastConfirmedAt: string | null;
  },
  nowMs = Date.now(),
): string {
  if (report.confirmationCount >= 1 && report.lastConfirmedAt) {
    return `Marked working by ${report.confirmationCount} driver(s) · Last confirmed ${formatRelativeTime(report.lastConfirmedAt, nowMs)}`;
  }
  return `Last reported ${formatRelativeTime(report.createdAt, nowMs)}`;
}
