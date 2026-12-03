// ข้อความสถานะภาษาไทย: label สั้นสำหรับตาราง, detail บอกปัญหาและวิธีแก้
import { STATUS, BARCODE_MAX_CHARS } from './validator.js';

export function describeStatus(row) {
  switch (row.status) {
    case STATUS.VALID:
      return { label: 'พร้อมสร้าง', detail: '' };
    case STATUS.EMPTY:
      return { label: 'ไม่มีข้อมูล', detail: 'ช่องนี้ว่าง' };
    case STATUS.SCIENTIFIC:
      return {
        label: 'Excel แปลงเป็น E+',
        detail: 'ตัวเลขถูกปัดเศษไปแล้ว ตั้งรูปแบบคอลัมน์ใน Excel เป็น Text พิมพ์ค่าเดิมใหม่ แล้ว copy มาวางอีกครั้ง',
      };
    case STATUS.DUPLICATE:
      return { label: `ซ้ำกับแถว ${row.duplicateOf + 1}`, detail: 'ค่านี้มีอยู่แล้วด้านบน' };
    case STATUS.TOOLONG:
      return { label: 'ยาวเกินกว่าที่ QR ใส่ได้', detail: 'QR ใส่ได้ประมาณ 2,300 ตัวอักษรอังกฤษ หรือ 770 ตัวอักษรไทย ให้แบ่งข้อมูลให้สั้นลง' };
    case STATUS.INVALID_COORDINATES:
      return {
        label: 'อ่านพิกัดไม่ได้',
        detail: 'ตรวจว่าพิกัดมีทั้งละติจูด (−90 ถึง 90) และลองจิจูด (−180 ถึง 180) เช่น 13.7563, 100.5018',
      };
    default:
      return { label: row.status, detail: '' };
  }
}

/** เหตุผลที่แถวนี้ได้แค่ QR ไม่มี Barcode (ว่าง = สร้าง Barcode ได้) */
/** แถวลิงก์แผนที่ได้เฉพาะ QR: ใช้รูปแบบข้อความเดียวกับข้อความที่ใส่ใน Barcode ไม่ได้ */
export const MAP_BARCODE_NOTE = 'สร้างได้เฉพาะ QR: ลิงก์แผนที่ใส่ใน Barcode ไม่ได้ ต้องสแกนด้วยกล้องมือถือเพื่อเปิด Google Maps';

export function barcodeNote(check) {
  if (check.ok) return '';
  if (check.reason === 'nonascii') return 'สร้างได้เฉพาะ QR: Barcode ใส่ได้แค่ตัวอักษรอังกฤษ ตัวเลข และสัญลักษณ์ (ภาษาไทยใส่ไม่ได้)';
  return `สร้างได้เฉพาะ QR: ยาวเกิน ${BARCODE_MAX_CHARS} ตัวอักษร Barcode จะยาวจนสแกนไม่ได้`;
}
