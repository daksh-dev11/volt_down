import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { INDIA_CENTER, INDIA_DEFAULT_ZOOM, USER_FOCUSED_ZOOM } from '../lib/constants';
import type { ReportWithStatus } from '../lib/types';

interface ChargerMapProps {
  reports: ReportWithStatus[];
  selectedReportId: string | null;
  onSelectReport: (reportId: string) => void;
  focusCoords?: { latitude: number; longitude: number } | null;
}

const OFFLINE_TILE_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP89OnTfwAJZgPNl09lWQAAAABJRU5ErkJggg==';

function createOfflineAwareTileLayer(): L.TileLayer {
  const OfflineAwareTileLayer = L.TileLayer.extend({
    createTile(
      this: L.TileLayer,
      coords: L.Coords,
      done: L.DoneCallback,
    ): HTMLElement {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        return L.TileLayer.prototype.createTile.call(this, coords, done);
      }

      const tile = document.createElement('img');
      const url = this.getTileUrl(coords);
      tile.alt = '';
      tile.setAttribute('role', 'presentation');
      tile.setAttribute('data-tile-offline', 'true');

      if (typeof caches === 'undefined') {
        tile.onload = () => done(undefined, tile);
        tile.onerror = () => done(undefined, tile);
        tile.src = OFFLINE_TILE_DATA_URL;
        return tile;
      }

      void caches
        .open('osm-tiles')
        .then((cache) => cache.match(url))
        .then(async (cachedResponse) => {
          if (cachedResponse) {
            const blob = await cachedResponse.blob();
            const objectUrl = URL.createObjectURL(blob);
            tile.onload = () => {
              URL.revokeObjectURL(objectUrl);
              done(undefined, tile);
            };
            tile.onerror = () => {
              URL.revokeObjectURL(objectUrl);
              tile.src = OFFLINE_TILE_DATA_URL;
              done(undefined, tile);
            };
            tile.src = objectUrl;
            return;
          }
          tile.onload = () => done(undefined, tile);
          tile.onerror = () => done(undefined, tile);
          tile.src = OFFLINE_TILE_DATA_URL;
        })
        .catch(() => {
          tile.onload = () => done(undefined, tile);
          tile.onerror = () => done(undefined, tile);
          tile.src = OFFLINE_TILE_DATA_URL;
        });

      return tile;
    },
  });

  return new (OfflineAwareTileLayer as unknown as new (
    urlTemplate: string,
    options?: L.TileLayerOptions,
  ) => L.TileLayer)('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  });
}

function createPinIcon(isPending: boolean, isActive: boolean): L.DivIcon {
  const classes = [
    'voltdown-pin-core',
    isPending ? 'voltdown-pin-core--pending' : '',
    isActive ? 'voltdown-pin-core--active' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return L.divIcon({
    className: 'voltdown-pin-wrapper',
    html: `<div class="voltdown-pin" role="button" aria-label="Broken charger pin"><div class="${classes}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></div></div>`,
    iconSize: [48, 48],
    iconAnchor: [24, 24],
  });
}

export function ChargerMap({
  reports,
  selectedReportId,
  onSelectReport,
  focusCoords,
}: ChargerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const hasCenteredRef = useRef(false);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [INDIA_CENTER[0], INDIA_CENTER[1]],
      zoom: INDIA_DEFAULT_ZOOM,
      zoomControl: true,
      attributionControl: true,
    });

    createOfflineAwareTileLayer().addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = markersLayer;

    // Non-blocking auto-center on user GPS if granted
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!mapRef.current || hasCenteredRef.current) return;
          hasCenteredRef.current = true;
          mapRef.current.setView(
            [pos.coords.latitude, pos.coords.longitude],
            USER_FOCUSED_ZOOM,
            { animate: false },
          );
        },
        () => {
          // Graceful fallback to India overview
        },
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 120_000 },
      );
    }

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Re-sync markers when reports or selection change
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;

    layer.clearLayers();
    for (const report of reports) {
      const marker = L.marker([report.latitude, report.longitude], {
        icon: createPinIcon(report.isPendingSync, report.id === selectedReportId),
        title: report.stationName,
        alt: `${report.stationName} (${report.cpo})`,
      });
      marker.on('click', () => {
        onSelectReport(report.id);
      });
      marker.addTo(layer);
    }
  }, [reports, selectedReportId, onSelectReport]);

  // Pan to newly focused coordinates (e.g., right after submitting a report)
  useEffect(() => {
    if (!focusCoords || !mapRef.current) return;
    hasCenteredRef.current = true;
    mapRef.current.setView([focusCoords.latitude, focusCoords.longitude], USER_FOCUSED_ZOOM, {
      animate: false,
    });
  }, [focusCoords]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      aria-label="Map of reported broken EV chargers in India"
    />
  );
}
