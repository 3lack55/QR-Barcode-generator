import { describe, it, expect } from 'vitest';
import { isValidThaiId, normalizeId, validateIds, expectedCheckDigit } from '../src/client/validator.js';

// เลขตัวอย่างที่ checksum ถูกต้อง (สร้างขึ้นเอง ไม่ใช่ของบุคคลจริง)
const A = '1101700230708';
const B = '1234567890121';
const C = '3100500123458';

describe('isValidThaiId', () => {
  it('accepts a 13-digit id with a correct checksum', () => {
    expect(isValidThaiId(A)).toBe(true);
    expect(isValidThaiId(B)).toBe(true);
  });

  it('rejects a 13-digit id with a wrong checksum digit', () => {
    expect(isValidThaiId('1101700230705')).toBe(false);
  });

  it('rejects ids that are not exactly 13 digits', () => {
    expect(isValidThaiId('123456789012')).toBe(false);
    expect(isValidThaiId('12345678901234')).toBe(false);
    expect(isValidThaiId('12345678901a1')).toBe(false);
  });
});

describe('expectedCheckDigit', () => {
  it('returns the check digit the first 12 digits require', () => {
    expect(expectedCheckDigit('1101700230705')).toBe(8);
    expect(expectedCheckDigit('5000000000019')).toBe(0);
  });
});

describe('normalizeId', () => {
  it('removes dashes and spaces', () => {
    expect(normalizeId('1-1017-00230-70-8')).toBe(A);
    expect(normalizeId(' 1 1017 00230 70 8 ')).toBe(A);
  });

  it('removes non-breaking spaces and zero-width chars pasted from Excel/web', () => {
    expect(normalizeId(' 1101700230708​')).toBe(A);
  });

  it('strips a leading apostrophe used to force Excel text', () => {
    expect(normalizeId("'1101700230708")).toBe(A);
  });

  it('keeps letters so the validator can report a format error', () => {
    expect(normalizeId('11017OO230708')).toBe('11017OO230708');
  });
});

describe('validateIds', () => {
  it('marks a correct id as valid', () => {
    expect(validateIds([A])[0]).toMatchObject({ id: A, status: 'valid' });
  });

  it('marks an empty cell as empty', () => {
    expect(validateIds(['  '])[0].status).toBe('empty');
  });

  it('marks Excel scientific notation as scientific', () => {
    expect(validateIds(['1.10170E+12'])[0].status).toBe('scientific');
    expect(validateIds(['1.1017E+12'])[0].status).toBe('scientific');
  });

  it('marks wrong length or non-digits as format', () => {
    expect(validateIds(['123456'])[0].status).toBe('format');
    expect(validateIds(['11017OO230708'])[0].status).toBe('format');
  });

  it('marks a bad check digit as checksum', () => {
    expect(validateIds(['1101700230705'])[0].status).toBe('checksum');
  });

  it('marks the second and later occurrences as duplicate and points to the first row', () => {
    const r = validateIds([A, B, '1-1017-00230-70-8', A]);
    expect(r.map((x) => x.status)).toEqual(['valid', 'valid', 'duplicate', 'duplicate']);
    expect(r[2].duplicateOf).toBe(0);
    expect(r[3].duplicateOf).toBe(0);
  });

  it('does not count invalid ids as the first occurrence of a duplicate', () => {
    const r = validateIds(['1101700230705', '1101700230705']);
    expect(r.map((x) => x.status)).toEqual(['checksum', 'checksum']);
  });

  it('keeps the original raw text', () => {
    expect(validateIds(['1-1017-00230-70-8'])[0].raw).toBe('1-1017-00230-70-8');
  });

  it('handles a large batch', () => {
    const ids = Array.from({ length: 2000 }, (_, i) => (i % 2 ? C : B));
    const r = validateIds(ids);
    expect(r.filter((x) => x.status === 'valid')).toHaveLength(2);
  });
});
