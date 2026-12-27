import { EV_MODELS, MAX_VEHICLE_MODEL_LENGTH, OTHER_VEHICLE_OPTION, STORAGE_KEYS } from './constants';

export interface StoredVehicleSelection {
  selection: string; // either one of EV_MODELS or 'Other'
  customText: string;
}

export function saveLastVehicle(selection: string, customText: string): void {
  const payload: StoredVehicleSelection = {
    selection: selection.trim(),
    customText: customText.trim().slice(0, MAX_VEHICLE_MODEL_LENGTH),
  };
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_VEHICLE, JSON.stringify(payload));
  } catch {
    // Ignore unavailable localStorage
  }
}

export function loadLastVehicle(): StoredVehicleSelection {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LAST_VEHICLE);
    if (!raw) return { selection: '', customText: '' };

    const parsed = JSON.parse(raw) as Partial<StoredVehicleSelection>;
    if (typeof parsed.selection === 'string') {
      const isPreset = (EV_MODELS as readonly string[]).includes(parsed.selection);
      if (isPreset) {
        return { selection: parsed.selection, customText: '' };
      }
      if (parsed.selection === OTHER_VEHICLE_OPTION) {
        return {
          selection: OTHER_VEHICLE_OPTION,
          customText: typeof parsed.customText === 'string' ? parsed.customText : '',
        };
      }
    }
    return { selection: '', customText: '' };
  } catch {
    return { selection: '', customText: '' };
  }
}
