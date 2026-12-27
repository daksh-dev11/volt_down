export const INDIA_CENTER: readonly [number, number] = [20.5937, 78.9629];
export const INDIA_DEFAULT_ZOOM = 5;
export const USER_FOCUSED_ZOOM = 13;

export const INDIA_BOUNDS = {
  minLat: 6.0,
  maxLat: 38.0,
  minLng: 68.0,
  maxLng: 98.0,
} as const;

export const MAX_STATION_NAME_LENGTH = 120;
export const MAX_VEHICLE_MODEL_LENGTH = 80;
export const MAX_DESCRIPTION_LENGTH = 280;
export const MAX_PHOTO_BYTES = 256_000;
export const MAX_PHOTO_WIDTH = 1200;
export const SUBMIT_COOLDOWN_MS = 30_000;

export const STORAGE_KEYS = {
  LAST_SUBMIT_TS: 'voltdown:last_submit_ts',
  LAST_VEHICLE: 'voltdown:last_vehicle',
  CONFIRMED_REPORTS: 'voltdown:confirmed_reports',
} as const;

export const IDB_KEYS = {
  PENDING_REPORTS: 'voltdown:pending_reports',
  PENDING_CONFIRMATIONS: 'voltdown:pending_confirmations',
  CACHED_REPORTS: 'voltdown:cached_reports',
} as const;

export interface CpoEntry {
  readonly name: string;
  readonly slug: string;
  readonly xHandle: string | null;
}

export const CPO_REGISTRY = [
  { name: 'Tata Power EZ Charge', slug: 'tata-power-ez-charge', xHandle: '@TataPowerEZ' },
  { name: 'Statiq', slug: 'statiq', xHandle: '@StatiqIndia' },
  { name: 'Jio-bp pulse', slug: 'jio-bp-pulse', xHandle: '@jiobppulse' },
  { name: 'ChargeZone', slug: 'chargezone', xHandle: '@ChargeZoneIN' },
  { name: 'Zeon Charging', slug: 'zeon-charging', xHandle: '@ZeonCharging' },
  { name: 'Ather Grid', slug: 'ather-grid', xHandle: '@atherenergy' },
  { name: 'Ola Hypercharger', slug: 'ola-hypercharger', xHandle: '@OlaElectric' },
  { name: 'Other', slug: 'other', xHandle: null },
] as const satisfies readonly CpoEntry[];

export type CpoName = (typeof CPO_REGISTRY)[number]['name'];

export const CPO_NAMES: readonly CpoName[] = CPO_REGISTRY.map((entry) => entry.name);

export function getCpoByName(name: string): (typeof CPO_REGISTRY)[number] | undefined {
  return CPO_REGISTRY.find((entry) => entry.name === name);
}

export const FAILURE_REASONS = [
  "Gun Won't Lock",
  'Screen Dead',
  'Broken Charging Port',
  'App / Payment Failed',
  'Power Outage',
  'Slow Speed',
  'Closed',
] as const;

export type FailureReason = (typeof FAILURE_REASONS)[number];

export const EV_MODELS = [
  'Tata Nexon EV',
  'Tata Punch EV',
  'Tata Tiago EV',
  'Tata Tigor EV',
  'Tata Curvv EV',
  'MG ZS EV',
  'MG Windsor EV',
  'MG Comet EV',
  'Mahindra XUV400',
  'Mahindra BE 6',
  'Mahindra XEV 9e',
  'Hyundai Ioniq 5',
  'Hyundai Creta EV',
  'Kia EV6',
  'BYD Atto 3',
  'BYD Seal',
  'BYD eMAX 7',
  'Citroen eC3',
] as const;

export type EvModelName = (typeof EV_MODELS)[number];

export const OTHER_VEHICLE_OPTION = 'Other' as const;

export const OFFLINE_SYNC_BADGE_TEXT = 'Saved offline — will sync automatically';
export const SYNCED_BADGE_TEXT = 'Synced to live map';
