import { describe, expect, it } from 'vitest';
import { isWithinIndiaBounds, validateReportInput } from '../../src/lib/validation';
import type { ReportFormInput } from '../../src/lib/types';

function makeValidInput(overrides: Partial<ReportFormInput> = {}): ReportFormInput {
  return {
    stationName: 'Tata Power Phoenix Mall',
    cpo: 'Tata Power EZ Charge',
    reasons: ["Gun Won't Lock"],
    vehicleModel: 'Tata Nexon EV',
    description: 'Connector latch jammed on bay 2',
    latitude: 19.076,
    longitude: 72.8777,
    ...overrides,
  };
}

describe('Validation parity with Supabase CHECK constraints', () => {
  it('accepts a valid report input', () => {
    const result = validateReportInput(makeValidInput());
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
  });

  it('rejects empty or whitespace-only stationName and > 120 chars', () => {
    expect(validateReportInput(makeValidInput({ stationName: '   ' })).valid).toBe(false);
    expect(validateReportInput(makeValidInput({ stationName: 'A'.repeat(121) })).valid).toBe(false);
    expect(validateReportInput(makeValidInput({ stationName: 'A'.repeat(120) })).valid).toBe(true);
  });

  it('rejects description > 280 chars and accepts empty description', () => {
    expect(validateReportInput(makeValidInput({ description: '' })).valid).toBe(true);
    expect(validateReportInput(makeValidInput({ description: 'D'.repeat(280) })).valid).toBe(true);
    expect(validateReportInput(makeValidInput({ description: 'D'.repeat(281) })).valid).toBe(false);
  });

  it('rejects missing or invalid CPO', () => {
    expect(validateReportInput(makeValidInput({ cpo: '' })).valid).toBe(false);
    expect(
      validateReportInput(makeValidInput({ cpo: 'Invalid CPO' as ReportFormInput['cpo'] })).valid,
    ).toBe(false);
  });

  it('rejects empty or unknown reasons', () => {
    expect(validateReportInput(makeValidInput({ reasons: [] })).valid).toBe(false);
    expect(
      validateReportInput(
        makeValidInput({ reasons: ['Not A Reason'] as ReportFormInput['reasons'] }),
      ).valid,
    ).toBe(false);
  });

  it('rejects blank or > 80 char vehicleModel', () => {
    expect(validateReportInput(makeValidInput({ vehicleModel: '  ' })).valid).toBe(false);
    expect(validateReportInput(makeValidInput({ vehicleModel: 'V'.repeat(81) })).valid).toBe(false);
    expect(validateReportInput(makeValidInput({ vehicleModel: 'V'.repeat(80) })).valid).toBe(true);
  });

  it('enforces India bounding box lat [6.0, 38.0], lng [68.0, 98.0]', () => {
    expect(isWithinIndiaBounds(6.0, 68.0)).toBe(true);
    expect(isWithinIndiaBounds(38.0, 98.0)).toBe(true);
    expect(isWithinIndiaBounds(5.99, 77.0)).toBe(false);
    expect(isWithinIndiaBounds(38.01, 77.0)).toBe(false);
    expect(isWithinIndiaBounds(20.0, 67.99)).toBe(false);
    expect(isWithinIndiaBounds(20.0, 98.01)).toBe(false);
    expect(isWithinIndiaBounds(Number.NaN, 77.0)).toBe(false);
    expect(validateReportInput(makeValidInput({ latitude: 40.71, longitude: -74.0 })).valid).toBe(
      false,
    );
    expect(validateReportInput(makeValidInput({ latitude: null, longitude: null })).valid).toBe(
      false,
    );
  });
});
