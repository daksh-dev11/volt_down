import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  LocateFixed,
  MapPin,
  Upload,
  X,
} from 'lucide-react';
import { useBlobObjectUrl } from '../hooks/useBlobObjectUrl';
import {
  CPO_REGISTRY,
  FAILURE_REASONS,
  MAX_DESCRIPTION_LENGTH,
  MAX_STATION_NAME_LENGTH,
  OTHER_VEHICLE_OPTION,
} from '../lib/constants';
import { getCooldownRemainingSeconds, recordSubmissionTimestamp } from '../lib/cooldown';
import { compressPhoto } from '../lib/imageCompression';
import type {
  CompressedPhoto,
  CpoName,
  FailureReason,
  PendingReport,
  ValidationErrors,
} from '../lib/types';
import { isWithinIndiaBounds, validateReportInput } from '../lib/validation';
import { loadLastVehicle, saveLastVehicle } from '../lib/vehicleStorage';
import { VehiclePicker } from './VehiclePicker';

interface ReportSheetProps {
  onBack: () => void;
  onSubmitReport: (report: PendingReport) => Promise<void>;
}

type GpsStatus = 'locating' | 'ready' | 'error';

export function ReportSheet({ onBack, onSubmitReport }: ReportSheetProps) {
  const initialVehicle = useRef(loadLastVehicle());

  const [stationName, setStationName] = useState('');
  const [cpo, setCpo] = useState<CpoName | ''>('');
  const [reasons, setReasons] = useState<FailureReason[]>([]);
  const [vehicleSelection, setVehicleSelection] = useState(initialVehicle.current.selection);
  const [customVehicleText, setCustomVehicleText] = useState(initialVehicle.current.customText);
  const [description, setDescription] = useState('');

  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('locating');
  const [gpsMessage, setGpsMessage] = useState('Acquiring GPS location…');
  const [showManualCoords, setShowManualCoords] = useState(false);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');

  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);

  const [errors, setErrors] = useState<ValidationErrors>({});
  const [cooldownSeconds, setCooldownSeconds] = useState(() => getCooldownRemainingSeconds());

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const photoPreviewUrl = useBlobObjectUrl(photo?.blob ?? null);

  const captureGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage('GPS unavailable — enter coordinates manually.');
      setShowManualCoords(true);
      return;
    }

    setGpsStatus('locating');
    setGpsMessage('Acquiring GPS location…');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lng);
        setManualLat(String(lat));
        setManualLng(String(lng));
        setAccuracy(Math.round(pos.coords.accuracy));

        if (isWithinIndiaBounds(lat, lng)) {
          setGpsStatus('ready');
          setGpsMessage(`GPS locked (${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E)`);
          setErrors((prev) => ({ ...prev, location: undefined }));
        } else {
          setGpsStatus('error');
          setGpsMessage('Captured location is outside India bounds.');
          setShowManualCoords(true);
        }
      },
      () => {
        setGpsStatus('error');
        setGpsMessage('Location permission denied or timed out. Enter coordinates manually.');
        setShowManualCoords(true);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }, []);

  useEffect(() => {
    captureGps();
  }, [captureGps]);

  // Tick cooldown timer live while active
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const id = window.setInterval(() => {
      const next = getCooldownRemainingSeconds();
      setCooldownSeconds(next);
    }, 500);
    return () => window.clearInterval(id);
  }, [cooldownSeconds]);

  const toggleReason = (reason: FailureReason) => {
    setReasons((prev) =>
      prev.includes(reason) ? prev.filter((item) => item !== reason) : [...prev, reason],
    );
  };

  const handlePhotoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setIsCompressing(true);
    try {
      const compressed = await compressPhoto(file);
      setPhoto(compressed);
    } catch (err) {
      setPhoto(null);
      setPhotoError(
        err instanceof Error ? err.message : 'Unable to process selected image.',
      );
    } finally {
      setIsCompressing(false);
    }
  };

  const handleManualCoordsApply = () => {
    const parsedLat = Number(manualLat);
    const parsedLng = Number(manualLng);
    setLatitude(Number.isFinite(parsedLat) ? parsedLat : null);
    setLongitude(Number.isFinite(parsedLng) ? parsedLng : null);
    if (isWithinIndiaBounds(parsedLat, parsedLng)) {
      setGpsStatus('ready');
      setGpsMessage(`Manual pin (${parsedLat.toFixed(4)}° N, ${parsedLng.toFixed(4)}° E)`);
      setErrors((prev) => ({ ...prev, location: undefined }));
    } else {
      setErrors((prev) => ({
        ...prev,
        location: 'Enter valid India coordinates (lat 6°–38° N, lng 68°–98° E).',
      }));
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const remainingCooldown = getCooldownRemainingSeconds();
    if (remainingCooldown > 0) {
      setCooldownSeconds(remainingCooldown);
      return;
    }

    const effectiveVehicle =
      vehicleSelection === OTHER_VEHICLE_OPTION ? customVehicleText : vehicleSelection;

    const effectiveLat = showManualCoords && manualLat.trim() ? Number(manualLat) : latitude;
    const effectiveLng = showManualCoords && manualLng.trim() ? Number(manualLng) : longitude;

    const validation = validateReportInput({
      stationName,
      cpo,
      reasons,
      vehicleModel: effectiveVehicle,
      description,
      latitude: Number.isFinite(effectiveLat) ? effectiveLat : null,
      longitude: Number.isFinite(effectiveLng) ? effectiveLng : null,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    saveLastVehicle(vehicleSelection, customVehicleText);
    recordSubmissionTimestamp();

    const report: PendingReport = {
      id: crypto.randomUUID(),
      stationName: stationName.trim(),
      cpo: cpo as CpoName,
      reasons: [...reasons],
      vehicleModel: effectiveVehicle.trim(),
      description: description.trim() ? description.trim() : null,
      latitude: effectiveLat as number,
      longitude: effectiveLng as number,
      photoBlob: photo?.blob ?? null,
      photoMimeType: photo?.mimeType ?? null,
      photoUrl: null,
      createdAt: new Date().toISOString(),
      syncAttempts: 0,
    };

    await onSubmitReport(report);
  };

  return (
    <div className="flex min-h-[100dvh] w-full flex-col bg-slate-50">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b-2 border-neutral-950 bg-neutral-950 px-3 py-2 text-white">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to map"
          className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-black text-white">Report Dead Charger</h1>
          <p className="truncate text-[11px] font-semibold text-neutral-300">
            Instant share card · Works offline
          </p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="mx-auto flex w-full md:max-w-lg flex-1 flex-col">
        <div className="flex-1 space-y-5 px-4 py-4 pb-28">
          {/* 1. Location & Station Name */}
          <section className="space-y-3 rounded-2xl border-2 border-neutral-900 bg-white p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-neutral-700">
                  <MapPin className="h-4 w-4 text-red-700" aria-hidden="true" />
                  Location
                </span>
                <p
                  className={`mt-1 text-xs font-bold ${
                    gpsStatus === 'ready'
                      ? 'text-emerald-800'
                      : gpsStatus === 'error'
                        ? 'text-red-800'
                        : 'text-neutral-700'
                  }`}
                >
                  {gpsMessage}
                  {gpsStatus === 'ready' && accuracy !== null ? ` (±${accuracy}m)` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={captureGps}
                className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-1 rounded-xl border-2 border-neutral-900 bg-slate-100 px-3 text-xs font-extrabold text-neutral-950"
              >
                <LocateFixed className="h-4 w-4" aria-hidden="true" />
                Retry
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowManualCoords((prev) => !prev)}
              className="inline-flex min-h-12 items-center text-xs font-extrabold text-neutral-900 underline underline-offset-4"
            >
              {showManualCoords ? 'Hide manual coordinates' : 'Adjust coordinates manually'}
            </button>

            {showManualCoords && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="manual-lat" className="block text-xs font-bold text-neutral-800">
                    Latitude (6–38)
                  </label>
                  <input
                    id="manual-lat"
                    type="number"
                    step="any"
                    value={manualLat}
                    onChange={(e) => setManualLat(e.target.value)}
                    onBlur={handleManualCoordsApply}
                    placeholder="19.0760"
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-neutral-900 bg-white px-3 text-sm font-semibold text-neutral-950"
                  />
                </div>
                <div>
                  <label htmlFor="manual-lng" className="block text-xs font-bold text-neutral-800">
                    Longitude (68–98)
                  </label>
                  <input
                    id="manual-lng"
                    type="number"
                    step="any"
                    value={manualLng}
                    onChange={(e) => setManualLng(e.target.value)}
                    onBlur={handleManualCoordsApply}
                    placeholder="72.8777"
                    className="mt-1 min-h-12 w-full rounded-xl border-2 border-neutral-900 bg-white px-3 text-sm font-semibold text-neutral-950"
                  />
                </div>
              </div>
            )}

            {errors.location && (
              <p role="alert" className="text-xs font-bold text-red-800">
                {errors.location}
              </p>
            )}

            <div className="pt-1">
              <label
                htmlFor="station-name"
                className="block text-sm font-extrabold text-neutral-950"
              >
                Station Name <span className="text-red-700">*</span>
              </label>
              <input
                id="station-name"
                type="text"
                value={stationName}
                maxLength={MAX_STATION_NAME_LENGTH}
                onChange={(e) => setStationName(e.target.value)}
                placeholder="e.g., Phoenix Mall Hub, Lower Parel"
                className="mt-1.5 min-h-12 w-full rounded-xl border-2 border-neutral-900 bg-white px-3.5 text-sm font-semibold text-neutral-950 placeholder:text-neutral-500 focus:border-red-700 focus:outline-none"
              />
              {errors.stationName && (
                <p role="alert" className="mt-1 text-xs font-bold text-red-800">
                  {errors.stationName}
                </p>
              )}
            </div>
          </section>

          {/* 2. CPO Selector */}
          <section className="space-y-2">
            <p className="text-sm font-extrabold text-neutral-950">
              Charging Operator (CPO) <span className="text-red-700">*</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {CPO_REGISTRY.map((entry) => {
                const selected = cpo === entry.name;
                return (
                  <button
                    key={entry.slug}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setCpo(entry.name)}
                    className={`min-h-12 min-w-12 rounded-xl border-2 px-3.5 text-xs font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 ${
                      selected
                        ? 'border-neutral-950 bg-neutral-950 text-white'
                        : 'border-neutral-900 bg-white text-neutral-950 hover:bg-slate-100'
                    }`}
                  >
                    {entry.name}
                  </button>
                );
              })}
            </div>
            {errors.cpo && (
              <p role="alert" className="text-xs font-bold text-red-800">
                {errors.cpo}
              </p>
            )}
          </section>

          {/* 3. Failure Reasons */}
          <section className="space-y-2">
            <p className="text-sm font-extrabold text-neutral-950">
              Failure Reasons (pick 1 or more) <span className="text-red-700">*</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {FAILURE_REASONS.map((reason) => {
                const selected = reasons.includes(reason);
                return (
                  <button
                    key={reason}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleReason(reason)}
                    className={`min-h-12 min-w-12 rounded-xl border-2 px-3.5 text-xs font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 ${
                      selected
                        ? 'border-red-900 bg-red-700 text-white'
                        : 'border-neutral-900 bg-white text-neutral-950 hover:bg-red-50'
                    }`}
                  >
                    {reason}
                  </button>
                );
              })}
            </div>
            {errors.reasons && (
              <p role="alert" className="text-xs font-bold text-red-800">
                {errors.reasons}
              </p>
            )}
          </section>

          {/* 4. Vehicle Selector */}
          <section>
            <VehiclePicker
              selection={vehicleSelection}
              customText={customVehicleText}
              error={errors.vehicleModel}
              onChangeSelection={setVehicleSelection}
              onChangeCustomText={setCustomVehicleText}
            />
          </section>

          {/* 5. Optional Photo */}
          <section className="space-y-2.5">
            <p className="text-sm font-extrabold text-neutral-950">
              Photo <span className="text-xs font-semibold text-neutral-600">(Optional)</span>
            </p>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handlePhotoSelected}
            />
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoSelected}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={isCompressing}
                className="inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border-2 border-neutral-950 bg-neutral-950 px-3 text-sm font-extrabold text-white disabled:opacity-60"
              >
                <Camera className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                Take Photo
              </button>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                disabled={isCompressing}
                className="inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border-2 border-neutral-950 bg-white px-3 text-sm font-extrabold text-neutral-950 disabled:opacity-60"
              >
                <Upload className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                Upload
              </button>
            </div>

            {isCompressing && (
              <p className="text-xs font-bold text-neutral-700">Compressing photo below 250KB…</p>
            )}

            {photoError && (
              <p role="alert" className="text-xs font-bold text-red-800">
                {photoError}
              </p>
            )}

            {photo && photoPreviewUrl && (
              <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-neutral-900 bg-white p-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={photoPreviewUrl}
                    alt="Attached charger photo preview"
                    className="h-16 w-16 shrink-0 rounded-lg border border-neutral-300 object-cover"
                  />
                  <div className="min-w-0 text-xs">
                    <p className="font-extrabold text-neutral-950">Photo ready</p>
                    <p className="font-semibold text-neutral-700">
                      {Math.max(1, Math.round(photo.compressedSize / 1024))} KB · {photo.width}×
                      {photo.height} · {photo.mimeType.replace('image/', '').toUpperCase()}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  aria-label="Remove attached photo"
                  className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border-2 border-neutral-900 bg-slate-100 text-neutral-950"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            )}
          </section>

          {/* 6. Short Note */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="description"
                className="text-sm font-extrabold text-neutral-950"
              >
                Short Note{' '}
                <span className="text-xs font-semibold text-neutral-600">(Optional)</span>
              </label>
              <span className="text-xs font-bold text-neutral-700">
                {description.length}/{MAX_DESCRIPTION_LENGTH}
              </span>
            </div>
            <textarea
              id="description"
              rows={2}
              maxLength={MAX_DESCRIPTION_LENGTH}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Bay number, error code, or helpful detail…"
              className="w-full rounded-xl border-2 border-neutral-900 bg-white px-3.5 py-2.5 text-sm font-semibold text-neutral-950 placeholder:text-neutral-500 focus:border-red-700 focus:outline-none"
            />
            {errors.description && (
              <p role="alert" className="text-xs font-bold text-red-800">
                {errors.description}
              </p>
            )}
          </section>
        </div>

        {/* Sticky Bottom Submit Bar */}
        <div className="safe-bottom sticky bottom-0 z-20 border-t-2 border-neutral-950 bg-white px-4 pt-3 shadow-[0_-4px_16px_rgba(10,10,10,0.12)]">
          {cooldownSeconds > 0 && (
            <p role="alert" className="mb-2 text-center text-xs font-extrabold text-amber-950">
              Please wait {cooldownSeconds}s before submitting another report
            </p>
          )}
          <button
            type="submit"
            disabled={isCompressing}
            className="inline-flex min-h-[52px] w-full items-center justify-center rounded-xl border-2 border-neutral-950 bg-red-700 px-5 text-base font-black text-white shadow-sm transition-colors hover:bg-red-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
          >
            Submit Report
          </button>
        </div>
      </form>
    </div>
  );
}
