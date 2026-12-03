import { describe, it, expect } from 'vitest';
import { maskValue, PRESETS, selectTargets, barcodeOptions } from '../src/client/codes.js';

describe('maskValue', () => {
  it('keeps the last 4 characters and hides the rest with X', () => {
    expect(maskValue('1101700230708')).toBe('XXXXXXXXX0708');
    expect(maskValue('ABC-12345')).toBe('XXXXX2345');
  });

  it('hides everything when the value is 4 characters or shorter', () => {
    expect(maskValue('1234')).toBe('XXXX');
    expect(maskValue('AB')).toBe('XX');
  });
});

describe('PRESETS', () => {
  it('has small, medium and large, growing in size', () => {
    const { small, medium, large } = PRESETS;
    expect(small.qr).toBeLessThan(medium.qr);
    expect(medium.qr).toBeLessThan(large.qr);
    expect(small.barWidth).toBeLessThan(large.barWidth);
  });
});

describe('selectTargets', () => {
  const ok = { ok: true };
  const results = [
    { value: 'A', status: 'valid', barcode: ok },
    { value: 'A', status: 'duplicate', barcode: ok, duplicateOf: 0 },
    { value: '1.1E+12', status: 'scientific', barcode: ok },
    { value: '', status: 'empty', barcode: ok },
    { value: 'x', status: 'toolong', barcode: ok },
    { value: 'ไทย', status: 'valid', barcode: { ok: false, reason: 'nonascii' } },
  ];

  it('takes valid rows (including ones that can only get a QR) when skipping problems', () => {
    expect(selectTargets(results, { skipProblems: true }).map((t) => t.index)).toEqual([0, 5]);
  });

  it('also takes duplicates when not skipping, but never scientific, empty or too long', () => {
    expect(selectTargets(results, { skipProblems: false }).map((t) => t.index)).toEqual([0, 1, 5]);
  });

  it('passes the value and whether a barcode is possible', () => {
    expect(selectTargets(results, { skipProblems: true })[1]).toEqual({ index: 5, value: 'ไทย', barcodeOk: false });
  });

  it('skips QR-only values in barcode mode', () => {
    expect(selectTargets(results, { skipProblems: true, type: 'barcode' }).map(t => t.index)).toEqual([0]);
  });
});

describe('barcodeOptions', () => {
  it('uses Code 128 with a quiet zone of at least 10 bar widths', () => {
    const o = barcodeOptions('ABC', PRESETS.medium, { showText: true, mask: false });
    expect(o.format).toBe('CODE128');
    expect(o.marginLeft).toBeGreaterThanOrEqual(10 * o.width);
    expect(o.marginRight).toBeGreaterThanOrEqual(10 * o.width);
  });

  it('shows the value under the bars as-is', () => {
    expect(barcodeOptions('AB-12', PRESETS.medium, { showText: true, mask: false }).text).toBe('AB-12');
  });

  it('shows the masked value when masking', () => {
    expect(barcodeOptions('AB-12345', PRESETS.medium, { showText: true, mask: true }).text).toBe('XXXX2345');
  });

  it('can hide the text', () => {
    expect(barcodeOptions('A', PRESETS.medium, { showText: false, mask: false }).displayValue).toBe(false);
  });
});
