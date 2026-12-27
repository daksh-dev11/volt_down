import { getCpoByName, type CpoName, type FailureReason } from './constants';
import { formatIstTimestamp } from './time';

const MAX_TWEET_LENGTH = 280;

export interface TweetCompositionInput {
  stationName: string;
  cpo: CpoName;
  reasons: readonly FailureReason[];
  vehicleModel: string;
  createdAt: string | Date;
}

export function slugifyStationName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'station';
}

export function buildShareCardFilename(stationName: string, createdAt: string | Date): string {
  const date = createdAt instanceof Date ? createdAt : new Date(createdAt);
  const parts = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  }).formatToParts(date);

  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '00';

  const stamp = `${getPart('year')}${getPart('month')}${getPart('day')}-${getPart('hour')}${getPart('minute')}`;
  return `voltdown-${slugifyStationName(stationName)}-${stamp}.png`;
}

function composeTweet(
  stationName: string,
  cpoLabel: string,
  reasonsText: string,
  vehicleModel: string,
  timestampIst: string,
): string {
  return `CHARGER DOWN at ${stationName} (${cpoLabel}). Issue: ${reasonsText}. Vehicle: ${vehicleModel}. Reported at ${timestampIst}. #VoltDown #EVIndia`;
}

export function buildTweetText(input: TweetCompositionInput): string {
  const cpoEntry = getCpoByName(input.cpo);
  const cpoLabel = cpoEntry?.xHandle ? `${input.cpo} ${cpoEntry.xHandle}` : input.cpo;
  const reasonsText = input.reasons.join(', ');
  const timestampIst = formatIstTimestamp(input.createdAt);
  const cleanStation = input.stationName.trim();
  const cleanVehicle = input.vehicleModel.trim();

  const fullText = composeTweet(cleanStation, cpoLabel, reasonsText, cleanVehicle, timestampIst);
  if (fullText.length <= MAX_TWEET_LENGTH) {
    return fullText;
  }

  const fixedOverhead = fullText.length - cleanStation.length;
  const maxStationLength = Math.max(4, MAX_TWEET_LENGTH - fixedOverhead - 1);
  const truncatedStation = `${cleanStation.slice(0, maxStationLength).trimEnd()}…`;

  const truncated = composeTweet(
    truncatedStation,
    cpoLabel,
    reasonsText,
    cleanVehicle,
    timestampIst,
  );
  if (truncated.length <= MAX_TWEET_LENGTH) {
    return truncated;
  }

  return `${truncated.slice(0, MAX_TWEET_LENGTH - 1)}…`;
}

export function buildTweetIntentUrl(input: TweetCompositionInput): string {
  const text = buildTweetText(input);
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
}
