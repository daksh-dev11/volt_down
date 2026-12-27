import { useMemo, useState } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import { EV_MODELS, MAX_VEHICLE_MODEL_LENGTH, OTHER_VEHICLE_OPTION } from '../lib/constants';

interface VehiclePickerProps {
  selection: string;
  customText: string;
  error?: string;
  onChangeSelection: (selection: string) => void;
  onChangeCustomText: (text: string) => void;
}

export function VehiclePicker({
  selection,
  customText,
  error,
  onChangeSelection,
  onChangeCustomText,
}: VehiclePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [...EV_MODELS];
    return EV_MODELS.filter((model) => model.toLowerCase().includes(q));
  }, [query]);

  const displayLabel =
    selection === OTHER_VEHICLE_OPTION
      ? customText.trim()
        ? `Other: ${customText.trim()}`
        : 'Other (enter below)'
      : selection || 'Select EV model';

  return (
    <div className="space-y-2">
      <label className="block text-sm font-extrabold text-neutral-950">
        Vehicle Model <span className="text-red-700">*</span>
      </label>

      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Vehicle Model: ${displayLabel}`}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex min-h-12 w-full items-center justify-between rounded-xl border-2 border-neutral-900 bg-white px-3.5 text-left text-sm font-bold text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
      >
        <span className={selection ? 'text-neutral-950' : 'text-neutral-600'}>
          {displayLabel}
        </span>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-neutral-900 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div className="rounded-xl border-2 border-neutral-900 bg-white p-2 shadow-lg">
          <div className="relative mb-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-600"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search EV model…"
              aria-label="Search EV model"
              className="min-h-12 w-full rounded-lg border border-neutral-400 bg-slate-50 pr-3 pl-9 text-sm font-semibold text-neutral-950 placeholder:text-neutral-500 focus:border-neutral-950 focus:outline-none"
            />
          </div>

          <ul
            role="listbox"
            aria-label="EV models"
            className="max-h-60 space-y-1 overflow-y-auto"
          >
            {filteredModels.map((model) => {
              const selected = selection === model;
              return (
                <li key={model}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChangeSelection(model);
                      onChangeCustomText('');
                      setIsOpen(false);
                      setQuery('');
                    }}
                    className={`flex min-h-12 w-full items-center justify-between rounded-lg px-3 text-left text-sm font-bold ${
                      selected
                        ? 'bg-neutral-950 text-white'
                        : 'bg-white text-neutral-950 hover:bg-slate-100'
                    }`}
                  >
                    <span>{model}</span>
                    {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  </button>
                </li>
              );
            })}

            <li>
              <button
                type="button"
                role="option"
                aria-selected={selection === OTHER_VEHICLE_OPTION}
                onClick={() => {
                  onChangeSelection(OTHER_VEHICLE_OPTION);
                  setIsOpen(false);
                  setQuery('');
                }}
                className={`flex min-h-12 w-full items-center justify-between rounded-lg border-t border-neutral-200 px-3 text-left text-sm font-extrabold ${
                  selection === OTHER_VEHICLE_OPTION
                    ? 'bg-neutral-950 text-white'
                    : 'bg-white text-neutral-950 hover:bg-slate-100'
                }`}
              >
                <span>{OTHER_VEHICLE_OPTION}</span>
                {selection === OTHER_VEHICLE_OPTION && (
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            </li>
          </ul>
        </div>
      )}

      {selection === OTHER_VEHICLE_OPTION && (
        <div>
          <label htmlFor="custom-vehicle" className="sr-only">
            Custom EV Model Name
          </label>
          <input
            id="custom-vehicle"
            type="text"
            value={customText}
            maxLength={MAX_VEHICLE_MODEL_LENGTH}
            onChange={(e) => onChangeCustomText(e.target.value)}
            placeholder="Enter your EV model (e.g., Volvo EX30)"
            className="min-h-12 w-full rounded-xl border-2 border-neutral-900 bg-white px-3.5 text-sm font-semibold text-neutral-950 placeholder:text-neutral-500 focus:border-red-700 focus:outline-none"
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-bold text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
