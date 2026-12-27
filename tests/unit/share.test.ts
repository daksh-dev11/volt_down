import { describe, expect, it } from 'vitest';
import {
  buildShareCardFilename,
  buildTweetIntentUrl,
  buildTweetText,
  slugifyStationName,
} from '../../src/lib/share';

describe('Post to X intent and filename builders', () => {
  const createdAt = '2026-12-27T13:35:00.000Z';

  it('includes CPO handle for registered CPOs', () => {
    const text = buildTweetText({
      stationName: 'Phoenix Mall Hub',
      cpo: 'Tata Power EZ Charge',
      reasons: ["Gun Won't Lock", 'Screen Dead'],
      vehicleModel: 'Tata Nexon EV',
      createdAt,
    });
    expect(text).toContain('CHARGER DOWN at Phoenix Mall Hub (Tata Power EZ Charge @TataPowerEZ).');
    expect(text).toContain("Issue: Gun Won't Lock, Screen Dead.");
    expect(text).toContain('Vehicle: Tata Nexon EV.');
    expect(text).toContain('IST');
    expect(text).toContain('#VoltDown #EVIndia');
    expect(text.length).toBeLessThanOrEqual(280);

    const url = buildTweetIntentUrl({
      stationName: 'Phoenix Mall Hub',
      cpo: 'Tata Power EZ Charge',
      reasons: ["Gun Won't Lock", 'Screen Dead'],
      vehicleModel: 'Tata Nexon EV',
      createdAt,
    });
    expect(url.startsWith('https://twitter.com/intent/tweet?text=')).toBe(true);
    const decoded = decodeURIComponent(url.replace('https://twitter.com/intent/tweet?text=', ''));
    expect(decoded).toBe(text);
  });

  it('omits X handle when CPO is Other', () => {
    const text = buildTweetText({
      stationName: 'Highway Dhaba Plaza',
      cpo: 'Other',
      reasons: ['Power Outage'],
      vehicleModel: 'MG Windsor EV',
      createdAt,
    });
    expect(text).toContain('CHARGER DOWN at Highway Dhaba Plaza (Other).');
    expect(text).not.toContain('Other )');
    expect(text).not.toContain('@');
  });

  it('truncates station name when composed tweet would exceed 280 chars', () => {
    const longStation = 'Ultra Mega Super Highway Express Charging Hub '.repeat(5).slice(0, 120);
    const text = buildTweetText({
      stationName: longStation,
      cpo: 'Tata Power EZ Charge',
      reasons: [
        "Gun Won't Lock",
        'Screen Dead',
        'Broken Charging Port',
        'App / Payment Failed',
        'Power Outage',
      ],
      vehicleModel: 'Mahindra XEV 9e',
      createdAt,
    });
    expect(text.length).toBeLessThanOrEqual(280);
    expect(text).toContain('@TataPowerEZ');
    expect(text).toContain('#VoltDown #EVIndia');
    expect(text).toContain('…');
  });

  it('slugifies station names and builds PNG filenames', () => {
    expect(slugifyStationName('Tata Power @ Phoenix Mall!')).toBe('tata-power-phoenix-mall');
    const filename = buildShareCardFilename('Phoenix Mall Hub', createdAt);
    expect(filename).toMatch(/^voltdown-phoenix-mall-hub-\d{8}-\d{4}\.png$/);
  });
});
