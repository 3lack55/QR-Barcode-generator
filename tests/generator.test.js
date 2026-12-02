// ตรวจว่ารหัสที่สร้าง "อ่านกลับ" ได้ตรงกับเลขบัตรทุกตัว
import { describe, it, expect } from 'vitest';
import jsQR from 'jsqr';
import JsBarcode from 'jsbarcode';
import { qrImage } from '../src/client/generator.js';
import { barcodeOptions, PRESETS } from '../src/client/codes.js';

const IDS = ['1101700230708', '1234567890121', '3100500123458', '5000000000010'];

describe('qrImage', () => {
  for (const size of ['small', 'medium', 'large']) {
    it(`QR (${size}) decodes back to the exact id`, () => {
      for (const id of IDS) {
        const img = qrImage(id, PRESETS[size]);
        expect(jsQR(img.data, img.width, img.width)?.data).toBe(id);
      }
    });
  }

  it('uses a whole number of pixels per module (crisp edges) and stays within the preset size', () => {
    for (const size of ['small', 'medium', 'large']) {
      const img = qrImage(IDS[0], PRESETS[size]);
      expect(img.width).toBeLessThanOrEqual(PRESETS[size].qr);
      expect(img.width % img.modulesWithMargin).toBe(0);
      expect(img.width / img.modulesWithMargin).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps a 4-module white quiet zone', () => {
    const img = qrImage(IDS[0], PRESETS.medium);
    const scale = img.width / img.modulesWithMargin;
    for (let x = 0; x < 4 * scale; x++) {
      const i = (x * img.width + x) * 4; // diagonal pixels inside the margin
      expect(img.data[i]).toBe(255);
    }
  });
});

describe('barcode encoding', () => {
  it('bars encode the raw id: identical to a plain Code 128 of the id, whatever text is shown', () => {
    for (const id of IDS) {
      const plain = {};
      JsBarcode(plain, id, { format: 'CODE128' });
      expect(plain.encodings[0].text).toBe(id);

      for (const textOpts of [
        { showText: true, mask: true },
        { showText: true, mask: false },
        { showText: false, mask: false },
      ]) {
        const ours = {};
        JsBarcode(ours, id, barcodeOptions(id, PRESETS.medium, textOpts));
        expect(ours.encodings[0].data).toBe(plain.encodings[0].data);
      }
    }
  });
});
