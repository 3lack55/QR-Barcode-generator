// การตั้งค่ารหัส: ขนาด, ตัวเลขใต้ Barcode, การซ่อนเลข และเลือกแถวที่จะสร้าง
import { STATUS } from './validator.js';

/**
 * ขนาดสำเร็จรูป (หน่วย px ของภาพที่สร้าง)
 * qr = ความกว้าง QR, barWidth = ความกว้างแท่งเล็กสุดของ Barcode, barHeight = ความสูงแท่ง
 */
export const PRESETS = {
  small: { label: 'เล็ก', qr: 120, barWidth: 1, barHeight: 40, fontSize: 12 },
  medium: { label: 'กลาง', qr: 200, barWidth: 2, barHeight: 60, fontSize: 16 },
  large: { label: 'ใหญ่', qr: 300, barWidth: 3, barHeight: 90, fontSize: 22 },
};

export function formatId(id) {
  return `${id[0]}-${id.slice(1, 5)}-${id.slice(5, 10)}-${id.slice(10, 12)}-${id[12]}`;
}

/** ซ่อนหลักที่ 2–10 เหลือหลักแรกและ 3 หลักท้าย */
export function maskId(id) {
  return `${id[0]}-XXXX-XXXXX-${id.slice(10, 12)}-${id[12]}`;
}

/**
 * เลือกแถวที่จะสร้างรหัส
 * skipProblems = true → เฉพาะแถวที่ถูกต้อง
 * skipProblems = false → ทุกแถวที่มีเลข ยกเว้นแถวที่ Excel แปลงเป็น E+12 (ค่าเสียไปแล้ว)
 * confirmed = เลขที่ไม่ผ่านสูตรตรวจ แต่ผู้ใช้ยืนยันว่าถูกตามต้นฉบับ → สร้างให้แม้ skipProblems = true
 */
export function selectTargets(results, { skipProblems, confirmed = new Set() }) {
  const out = [];
  results.forEach((r, index) => {
    if (r.status === STATUS.EMPTY || r.status === STATUS.SCIENTIFIC) return;
    const ok = r.status === STATUS.VALID || (r.status === STATUS.CHECKSUM && confirmed.has(r.id));
    if (skipProblems && !ok) return;
    out.push({ index, id: r.id });
  });
  return out;
}

/** ตัวเลือก JsBarcode: แท่งเข้ารหัสเลขดิบเสมอ ส่วน text คือสิ่งที่พิมพ์ใต้แท่งเท่านั้น */
export function barcodeOptions(id, preset, { showText, mask }) {
  const quiet = 10 * preset.barWidth;
  const human = id.length === 13 ? (mask ? maskId(id) : formatId(id)) : id;
  return {
    format: 'CODE128',
    width: preset.barWidth,
    height: preset.barHeight,
    displayValue: showText,
    text: human,
    font: 'Chakra Petch, Anuphan, sans-serif',
    fontOptions: '500',
    fontSize: preset.fontSize,
    textMargin: Math.round(preset.fontSize / 3),
    margin: Math.round(preset.fontSize / 2),
    marginLeft: quiet,
    marginRight: quiet,
    background: '#ffffff',
    lineColor: '#000000',
  };
}
