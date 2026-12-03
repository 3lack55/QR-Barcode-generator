// การตั้งค่ารหัส: ขนาด, ข้อความใต้ Barcode, การซ่อนข้อมูล และเลือกแถวที่จะสร้าง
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

/** ซ่อนข้อมูล เหลือ 4 ตัวท้าย (สั้นกว่าหรือเท่ากับ 4 ตัว = ซ่อนทั้งหมด) */
export function maskValue(value) {
  const chars = [...value];
  if (chars.length <= 4) return 'X'.repeat(chars.length);
  return 'X'.repeat(chars.length - 4) + chars.slice(-4).join('');
}

/**
 * เลือกแถวที่จะสร้างรหัส
 * ไม่สร้างเสมอ: ช่องว่าง, Excel แปลงเป็น E+ (ค่าเสียแล้ว), ยาวเกิน QR
 * skipProblems = true → ข้ามค่าซ้ำด้วย
 */
export function selectTargets(results, { skipProblems, type }) {
  const out = [];
  results.forEach((r, index) => {
    if (r.status !== STATUS.VALID && r.status !== STATUS.DUPLICATE) return;
    if (skipProblems && r.status !== STATUS.VALID) return;
    if (r.coordinates) {
      out.push({ index, value: r.value, barcodeOk: false, type: 'qr' });
      return;
    }
    if (type === 'barcode' && !r.barcode.ok) return;
    out.push({ index, value: r.value, barcodeOk: r.barcode.ok });
  });
  return out;
}

/** ตัวเลือก JsBarcode: แท่งเข้ารหัสค่าจริงเสมอ ส่วน text คือสิ่งที่พิมพ์ใต้แท่งเท่านั้น */
export function barcodeOptions(value, preset, { showText, mask }) {
  const quiet = 10 * preset.barWidth;
  return {
    format: 'CODE128',
    width: preset.barWidth,
    height: preset.barHeight,
    displayValue: showText,
    text: mask ? maskValue(value) : value,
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
