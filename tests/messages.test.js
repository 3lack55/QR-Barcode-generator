import { describe, it, expect } from 'vitest';
import { describeStatus, barcodeNote } from '../src/client/messages.js';

describe('describeStatus', () => {
  it('valid', () => {
    expect(describeStatus({ status: 'valid', value: 'A' }).label).toBe('พร้อมสร้าง');
  });

  it('empty', () => {
    expect(describeStatus({ status: 'empty' }).label).toBe('ไม่มีข้อมูล');
  });

  it('scientific: tells how to fix it in Excel', () => {
    const d = describeStatus({ status: 'scientific' });
    expect(d.label).toContain('E+');
    expect(d.detail).toContain('Text');
  });

  it('duplicate: points to the 1-based row of the first occurrence', () => {
    expect(describeStatus({ status: 'duplicate', duplicateOf: 0 }).label).toBe('ซ้ำกับแถว 1');
  });

  it('toolong: says the value is too long for a QR code', () => {
    expect(describeStatus({ status: 'toolong' }).label).toBe('ยาวเกินกว่าที่ QR ใส่ได้');
  });
});

describe('barcodeNote', () => {
  it('is empty when a barcode can be made', () => {
    expect(barcodeNote({ ok: true })).toBe('');
  });

  it('explains Thai text cannot go in a barcode', () => {
    expect(barcodeNote({ ok: false, reason: 'nonascii' })).toContain('ภาษาไทย');
  });

  it('explains long values make an unscannable barcode', () => {
    expect(barcodeNote({ ok: false, reason: 'long' })).toContain('80');
  });
});
