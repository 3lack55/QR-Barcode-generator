// ตรวจสอบเลขบัตรประจำตัวประชาชน 13 หลัก

/** สถานะที่เป็นไปได้ของแต่ละรายการ */
export const STATUS = {
  VALID: 'valid',
  EMPTY: 'empty',
  SCIENTIFIC: 'scientific', // Excel แปลงเป็น 1.23457E+12
  FORMAT: 'format', // ไม่ใช่ตัวเลข 13 หลัก
  CHECKSUM: 'checksum', // หลักที่ 13 ไม่ตรง
  DUPLICATE: 'duplicate',
};

const SCIENTIFIC_RE = /^\d+(\.\d+)?e\+?\d+$/i;
// ช่องว่างทุกชนิด, ขีด/ขีดยาว, zero-width
const STRIP_RE = /[\s ​-‍﻿\-‐-―]/g;

/** หลักที่ 13 ที่ถูกต้องตาม 12 หลักแรก */
export function expectedCheckDigit(id) {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(id[i]) * (13 - i);
  return (11 - (sum % 11)) % 10;
}

export function isValidThaiId(id) {
  if (!/^\d{13}$/.test(id)) return false;
  return expectedCheckDigit(id) === Number(id[12]);
}

/** ตัดช่องว่าง ขีด และ ' นำหน้า (ที่ใช้บังคับ Text ใน Excel) */
export function normalizeId(raw) {
  return String(raw ?? '').replace(STRIP_RE, '').replace(/^'/, '');
}

/**
 * @param {string[]} raws ค่าดิบจากคอลัมน์เลขบัตร
 * @returns {{raw: string, id: string, status: string, duplicateOf?: number}[]}
 */
export function validateIds(raws) {
  const firstSeen = new Map();
  return raws.map((raw, index) => {
    const id = normalizeId(raw);
    let status;
    if (!id) status = STATUS.EMPTY;
    else if (SCIENTIFIC_RE.test(id)) status = STATUS.SCIENTIFIC;
    else if (!/^\d{13}$/.test(id)) status = STATUS.FORMAT;
    else if (!isValidThaiId(id)) status = STATUS.CHECKSUM;
    else if (firstSeen.has(id)) {
      return { raw, id, status: STATUS.DUPLICATE, duplicateOf: firstSeen.get(id) };
    } else {
      firstSeen.set(id, index);
      status = STATUS.VALID;
    }
    return { raw, id, status };
  });
}
