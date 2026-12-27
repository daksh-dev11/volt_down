import { describe, expect, it } from 'vitest';
import {
  CPO_NAMES,
  CPO_REGISTRY,
  EV_MODELS,
  FAILURE_REASONS,
  IDB_KEYS,
  INDIA_BOUNDS,
  INDIA_CENTER,
  MAX_DESCRIPTION_LENGTH,
  MAX_PHOTO_BYTES,
  MAX_PHOTO_WIDTH,
  MAX_STATION_NAME_LENGTH,
  MAX_VEHICLE_MODEL_LENGTH,
  STORAGE_KEYS,
  SUBMIT_COOLDOWN_MS,
  getCpoByName,
} from '../../src/lib/constants';

describe('Locked VoltDown constants', () => {
  it('locks the 8 CPOs with exact display names, slugs, and X handles', () => {
    expect(CPO_REGISTRY).toEqual([
      { name: 'Tata Power EZ Charge', slug: 'tata-power-ez-charge', xHandle: '@TataPowerEZ' },
      { name: 'Statiq', slug: 'statiq', xHandle: '@StatiqIndia' },
      { name: 'Jio-bp pulse', slug: 'jio-bp-pulse', xHandle: '@jiobppulse' },
      { name: 'ChargeZone', slug: 'chargezone', xHandle: '@ChargeZoneIN' },
      { name: 'Zeon Charging', slug: 'zeon-charging', xHandle: '@ZeonCharging' },
      { name: 'Ather Grid', slug: 'ather-grid', xHandle: '@atherenergy' },
      { name: 'Ola Hypercharger', slug: 'ola-hypercharger', xHandle: '@OlaElectric' },
      { name: 'Other', slug: 'other', xHandle: null },
    ]);
    expect(CPO_NAMES).toHaveLength(8);
    expect(getCpoByName('Tata Power EZ Charge')?.xHandle).toBe('@TataPowerEZ');
    expect(getCpoByName('Other')?.xHandle).toBeNull();
    expect(getCpoByName('Unknown CPO')).toBeUndefined();
  });

  it('locks the 7 failure reasons', () => {
    expect(FAILURE_REASONS).toEqual([
      "Gun Won't Lock",
      'Screen Dead',
      'Broken Charging Port',
      'App / Payment Failed',
      'Power Outage',
      'Slow Speed',
      'Closed',
    ]);
  });

  it('locks the 18 Indian EV models', () => {
    expect(EV_MODELS).toEqual([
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
    ]);
    expect(EV_MODELS).toHaveLength(18);
  });

  it('locks India geographic bounds, limits, cooldown, and storage keys', () => {
    expect(INDIA_CENTER).toEqual([20.5937, 78.9629]);
    expect(INDIA_BOUNDS).toEqual({
      minLat: 6.0,
      maxLat: 38.0,
      minLng: 68.0,
      maxLng: 98.0,
    });
    expect(MAX_STATION_NAME_LENGTH).toBe(120);
    expect(MAX_VEHICLE_MODEL_LENGTH).toBe(80);
    expect(MAX_DESCRIPTION_LENGTH).toBe(280);
    expect(MAX_PHOTO_BYTES).toBe(256_000);
    expect(MAX_PHOTO_WIDTH).toBe(1200);
    expect(SUBMIT_COOLDOWN_MS).toBe(30_000);
    expect(STORAGE_KEYS.LAST_SUBMIT_TS).toBe('voltdown:last_submit_ts');
    expect(STORAGE_KEYS.LAST_VEHICLE).toBe('voltdown:last_vehicle');
    expect(IDB_KEYS.PENDING_REPORTS).toBe('voltdown:pending_reports');
    expect(IDB_KEYS.PENDING_CONFIRMATIONS).toBe('voltdown:pending_confirmations');
    expect(IDB_KEYS.CACHED_REPORTS).toBe('voltdown:cached_reports');
  });
});
