import { describe, it, expect } from 'vitest';
import { formatId, maskId, PRESETS, selectTargets, barcodeOptions } from '../src/client/codes.js';

const A = '1101700230708';

describe('formatId', () => {
  it('formats 13 digits as 1-4-5-2-1', () => {
    expect(formatId(A)).toBe('1-1017-00230-70-8');
  });
});

describe('maskId', () => {
  it('keeps the first digit and the last three, hides the rest', () => {
    expect(maskId(A)).toBe('1-XXXX-XXXXX-70-8');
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
  const results = [
    { id: A, status: 'valid' },
    { id: '1101700230705', status: 'checksum' },
    { id: A, status: 'duplicate' },
    { id: '123', status: 'format' },
    { id: '1.1E+12', status: 'scientific' },
    { id: '', status: 'empty' },
  ];

  it('takes only valid rows when skipping problems', () => {
    expect(selectTargets(results, { skipProblems: true }).map((t) => t.index)).toEqual([0]);
  });

  it('also takes checksum rows the user confirmed, while still skipping other problems', () => {
    const confirmed = new Set(['1101700230705', '123']);
    expect(selectTargets(results, { skipProblems: true, confirmed }).map((t) => t.index)).toEqual([0, 1]);
  });

  it('ignores confirmations for ids that are not checksum failures', () => {
    const confirmed = new Set(['123', '1.1E+12', A]);
    expect(selectTargets(results, { skipProblems: true, confirmed }).map((t) => t.index)).toEqual([0]);
  });

  it('takes every row with an id when not skipping, but never scientific or empty', () => {
    expect(selectTargets(results, { skipProblems: false }).map((t) => t.index)).toEqual([0, 1, 2, 3]);
  });
});

describe('barcodeOptions', () => {
  it('uses Code 128 with a quiet zone of at least 10 bar widths', () => {
    const o = barcodeOptions(A, PRESETS.medium, { showText: true, mask: false });
    expect(o.format).toBe('CODE128');
    expect(o.marginLeft).toBeGreaterThanOrEqual(10 * o.width);
    expect(o.marginRight).toBeGreaterThanOrEqual(10 * o.width);
  });

  it('shows the formatted number under the bars', () => {
    const o = barcodeOptions(A, PRESETS.medium, { showText: true, mask: false });
    expect(o.displayValue).toBe(true);
    expect(o.text).toBe('1-1017-00230-70-8');
  });

  it('shows the masked number when masking', () => {
    expect(barcodeOptions(A, PRESETS.medium, { showText: true, mask: true }).text).toBe('1-XXXX-XXXXX-70-8');
  });

  it('can hide the number', () => {
    expect(barcodeOptions(A, PRESETS.medium, { showText: false, mask: false }).displayValue).toBe(false);
  });
});
