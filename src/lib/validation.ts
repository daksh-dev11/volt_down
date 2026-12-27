import {
  CPO_NAMES,
  FAILURE_REASONS,
  INDIA_BOUNDS,
  MAX_DESCRIPTION_LENGTH,
  MAX_STATION_NAME_LENGTH,
  MAX_VEHICLE_MODEL_LENGTH,
} from './constants';
import type { CpoName, FailureReason, ReportFormInput, ValidationErrors } from './types';

export function isWithinIndiaBounds(latitude: number, longitude: number): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }
  return (
    latitude >= INDIA_BOUNDS.minLat &&
    latitude <= INDIA_BOUNDS.maxLat &&
    longitude >= INDIA_BOUNDS.minLng &&
    longitude <= INDIA_BOUNDS.maxLng
  );
}

export function isValidCpo(value: string): value is CpoName {
  return (CPO_NAMES as readonly string[]).includes(value);
}

export function isValidReason(value: string): value is FailureReason {
  return (FAILURE_REASONS as readonly string[]).includes(value);
}

export function validateReportInput(input: ReportFormInput): {
  valid: boolean;
  errors: ValidationErrors;
} {
  const errors: ValidationErrors = {};
  const trimmedStation = input.stationName.trim();
  const trimmedVehicle = input.vehicleModel.trim();

  if (trimmedStation.length < 1) {
    errors.stationName = 'Enter the station or mall name.';
  } else if (trimmedStation.length > MAX_STATION_NAME_LENGTH) {
    errors.stationName = `Station name must be ${MAX_STATION_NAME_LENGTH} characters or fewer.`;
  }

  if (!input.cpo || !isValidCpo(input.cpo)) {
    errors.cpo = 'Select the charging operator (CPO).';
  }

  if (
    input.reasons.length < 1 ||
    !input.reasons.every((reason) => isValidReason(reason))
  ) {
    errors.reasons = 'Pick at least one failure reason.';
  }

  if (trimmedVehicle.length < 1) {
    errors.vehicleModel = 'Select or enter your EV model.';
  } else if (trimmedVehicle.length > MAX_VEHICLE_MODEL_LENGTH) {
    errors.vehicleModel = `Vehicle model must be ${MAX_VEHICLE_MODEL_LENGTH} characters or fewer.`;
  }

  if (input.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Note must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
  }

  if (
    input.latitude === null ||
    input.longitude === null ||
    !isWithinIndiaBounds(input.latitude, input.longitude)
  ) {
    errors.location =
      'Capture a valid location inside India (lat 6°–38° N, lng 68°–98° E).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
