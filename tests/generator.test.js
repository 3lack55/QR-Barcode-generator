// ตรวจว่ารหัสที่สร้าง "อ่านกลับ" ได้ตรงกับข้อมูลทุกตัว
import { describe, it, expect } from 'vitest';
import jsQR from 'jsqr';
import JsBarcode from 'jsbarcode';
import { qrImage, chunkRanges } from '../src/client/generator.js';
import { barcodeOptions, PRESETS } from '../src/client/codes.js';

const VALUES = ['1101700230708', 'ABC-001', 'https://example.com/a?b=1', 'สินค้า ล็อต 12/3', '00042'];

describe('chunkRanges', () => {
  it('covers each row exactly once, including a partial final chunk', () => {
    expect(chunkRanges(2500, 1000)).toEqual([[0, 1000], [1000, 2000], [2000, 2500]]);
    expect(chunkRanges(1000, 1000)).toEqual([[0, 1000]]);
    expect(chunkRanges(0, 1000)).toEqual([]);
    expect(chunkRanges(12345, 1000).reduce((n, [start, end]) => n + end - start, 0)).toBe(12345);
  });

  it('rejects an invalid chunk size', () => {
    expect(() => chunkRanges(1, 0)).toThrow(RangeError);
  });
});

describe('qrImage', () => {
  for (const size of ['small', 'medium', 'large']) {
    it(`QR (${size}) decodes back to the exact value, Thai text included`, () => {
      for (const v of VALUES) {
        const img = qrImage(v, PRESETS[size]);
        expect(jsQR(img.data, img.width, img.width)?.data).toBe(v);
      }
    });
  }

  it('uses a whole number of pixels per module (crisp edges) and never shrinks below 3px per module', () => {
    for (const size of ['small', 'medium', 'large']) {
      const img = qrImage('ABC-001', PRESETS[size]);
      expect(img.width).toBeLessThanOrEqual(PRESETS[size].qr);
      expect(img.width % img.modulesWithMargin).toBe(0);
      expect(img.width / img.modulesWithMargin).toBeGreaterThanOrEqual(3);
    }
  });

  it('grows past the preset size for long values rather than becoming unscannable', () => {
    const img = qrImage('X'.repeat(500), PRESETS.small);
    expect(img.width / img.modulesWithMargin).toBeGreaterThanOrEqual(2);
    expect(jsQR(img.data, img.width, img.width)?.data).toBe('X'.repeat(500));
  });

  it('keeps a 4-module white quiet zone', () => {
    const img = qrImage('ABC', PRESETS.medium);
    const scale = img.width / img.modulesWithMargin;
    for (let x = 0; x < 4 * scale; x++) {
      const i = (x * img.width + x) * 4;
      expect(img.data[i]).toBe(255);
    }
  });
});

describe('barcode encoding', () => {
  it('bars encode the raw value: identical to a plain Code 128, whatever text is shown', () => {
    for (const v of ['1101700230708', 'ABC-001', '00042']) {
      const plain = {};
      JsBarcode(plain, v, { format: 'CODE128' });
      for (const textOpts of [
        { showText: true, mask: true },
        { showText: true, mask: false },
        { showText: false, mask: false },
      ]) {
        const ours = {};
        JsBarcode(ours, v, barcodeOptions(v, PRESETS.medium, textOpts));
        expect(ours.encodings.map((e) => e.data).join('')).toBe(plain.encodings.map((e) => e.data).join(''));
      }
    }
  });
});
