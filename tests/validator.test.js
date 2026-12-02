import { describe, it, expect } from 'vitest';
import { normalizeValue, validateValues, barcodeCheck, QR_MAX_BYTES, BARCODE_MAX_CHARS } from '../src/client/validator.js';

describe('normalizeValue', () => {
  it('trims surrounding spaces and non-breaking spaces but keeps inner text as-is', () => {
    expect(normalizeValue('  AB-12 34 ')).toBe('AB-12 34');
  });

  it('removes zero-width characters pasted from web pages', () => {
    expect(normalizeValue('​ABC﻿')).toBe('ABC');
  });

  it('strips one leading apostrophe used to force Excel text', () => {
    expect(normalizeValue("'0012345")).toBe('0012345');
  });

  it('keeps Thai text and symbols', () => {
    expect(normalizeValue('สินค้า #12/3')).toBe('สินค้า #12/3');
  });
});

describe('barcodeCheck', () => {
  it('accepts printable English letters, digits and symbols', () => {
    expect(barcodeCheck('ABC-123 /x').ok).toBe(true);
  });

  it('rejects Thai text (Code 128 cannot encode it)', () => {
    expect(barcodeCheck('สินค้า1')).toEqual({ ok: false, reason: 'nonascii' });
  });

  it('rejects values too long to scan as a barcode', () => {
    expect(barcodeCheck('A'.repeat(BARCODE_MAX_CHARS)).ok).toBe(true);
    expect(barcodeCheck('A'.repeat(BARCODE_MAX_CHARS + 1))).toEqual({ ok: false, reason: 'long' });
  });
});

describe('validateValues', () => {
  it('accepts any non-empty value', () => {
    const r = validateValues(['1101700230708', 'ABC-001', 'สมชาย', '42']);
    expect(r.map((x) => x.status)).toEqual(['valid', 'valid', 'valid', 'valid']);
  });

  it('keeps the original raw text and the cleaned value', () => {
    expect(validateValues(['  A1 '])[0]).toMatchObject({ raw: '  A1 ', value: 'A1' });
  });

  it('marks empty cells as empty', () => {
    expect(validateValues(['   '])[0].status).toBe('empty');
  });

  it('marks Excel scientific notation as scientific', () => {
    expect(validateValues(['1.10170E+12'])[0].status).toBe('scientific');
    expect(validateValues(['8.85E+15'])[0].status).toBe('scientific');
  });

  it('does not flag normal values that merely contain E', () => {
    expect(validateValues(['E12', 'SIZE-12E', '12E5'])[0].status).toBe('valid');
    expect(validateValues(['12E5'])[0].status).toBe('valid');
  });

  it('marks values too large for a QR code as toolong', () => {
    expect(validateValues(['A'.repeat(QR_MAX_BYTES)])[0].status).toBe('valid');
    expect(validateValues(['A'.repeat(QR_MAX_BYTES + 1)])[0].status).toBe('toolong');
    // Thai characters take 3 bytes each in UTF-8
    expect(validateValues(['ก'.repeat(Math.floor(QR_MAX_BYTES / 3) + 1)])[0].status).toBe('toolong');
  });

  it('marks later copies as duplicate and points to the first row', () => {
    const r = validateValues(['A', 'B', ' A ', 'A']);
    expect(r.map((x) => x.status)).toEqual(['valid', 'valid', 'duplicate', 'duplicate']);
    expect(r[2].duplicateOf).toBe(0);
    expect(r[3].duplicateOf).toBe(0);
  });

  it('treats different letter case as different values', () => {
    expect(validateValues(['abc', 'ABC']).map((x) => x.status)).toEqual(['valid', 'valid']);
  });

  it('attaches the barcode check to each row', () => {
    const r = validateValues(['ABC', 'ไทย']);
    expect(r[0].barcode.ok).toBe(true);
    expect(r[1].barcode).toEqual({ ok: false, reason: 'nonascii' });
  });

  it('handles a large batch', () => {
    const r = validateValues(Array.from({ length: 2000 }, (_, i) => `ITEM-${i % 1000}`));
    expect(r.filter((x) => x.status === 'duplicate')).toHaveLength(1000);
  });
});
