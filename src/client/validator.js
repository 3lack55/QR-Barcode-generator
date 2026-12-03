// ตรวจข้อมูลที่จะนำไปสร้าง QR / Barcode (รับข้อมูลอะไรก็ได้)

/** สถานะของแต่ละแถว */
export const STATUS = {
  VALID: 'valid',
  EMPTY: 'empty',
  SCIENTIFIC: 'scientific', // Excel แปลงตัวเลขยาวเป็น 1.23457E+12 (ค่าเดิมหายไปแล้ว)
  DUPLICATE: 'duplicate',
  TOOLONG: 'toolong', // ยาวเกินกว่าที่ QR ใส่ได้
  INVALID_COORDINATES: 'invalid-coordinates',
};

/** QR version 40 ระดับแก้ไขข้อผิดพลาด M โหมด byte ใส่ได้สูงสุด 2,331 ไบต์ */
export const QR_MAX_BYTES = 2331;
/** Barcode ยาวกว่านี้จะกว้างเกินกว่าจะสแกนได้จริง */
export const BARCODE_MAX_CHARS = 80;

const SCIENTIFIC_RE = /^\d+(\.\d+)?E\+\d+$/i;
const ZERO_WIDTH_RE = /[​-‍﻿]/g;
const EDGE_SPACE_RE = /^[\s ]+|[\s ]+$/g;
const encoder = new TextEncoder();

/** ตัดช่องว่างหัวท้าย ตัวอักษรล่องหน และ ' นำหน้า (ที่ใช้บังคับ Text ใน Excel) ข้อความข้างในคงเดิม */
export function normalizeValue(raw) {
  return String(raw ?? '')
    .replace(ZERO_WIDTH_RE, '')
    .replace(EDGE_SPACE_RE, '')
    .replace(/^'/, '');
}

/** Code 128 ใส่ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และสัญลักษณ์ (ASCII ที่พิมพ์ได้) */
export function barcodeCheck(value) {
  if (!/^[\x20-\x7e]+$/.test(value)) return { ok: false, reason: 'nonascii' };
  if (value.length > BARCODE_MAX_CHARS) return { ok: false, reason: 'long' };
  return { ok: true };
}

/**
 * @param {string[]} raws ค่าดิบจากคอลัมน์ที่เลือก
 * @returns {{raw, value, status, duplicateOf?, barcode:{ok, reason?}}[]}
 */
export function validateValues(raws) {
  const firstSeen = new Map();
  return raws.map((raw, index) => {
    const value = normalizeValue(raw);
    const row = { raw, value, status: STATUS.VALID, barcode: barcodeCheck(value) };
    if (!value) row.status = STATUS.EMPTY;
    else if (SCIENTIFIC_RE.test(value)) row.status = STATUS.SCIENTIFIC;
    else if (encoder.encode(value).length > QR_MAX_BYTES) row.status = STATUS.TOOLONG;
    else if (firstSeen.has(value)) {
      row.status = STATUS.DUPLICATE;
      row.duplicateOf = firstSeen.get(value);
    } else firstSeen.set(value, index);
    return row;
  });
}
