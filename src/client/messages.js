// ข้อความสถานะภาษาไทย: label สั้นสำหรับตาราง, detail บอกปัญหาและวิธีแก้
import { STATUS, expectedCheckDigit } from './validator.js';

export function describeStatus(row) {
  switch (row.status) {
    case STATUS.VALID:
      return { label: 'ถูกต้อง', detail: '' };
    case STATUS.EMPTY:
      return { label: 'ไม่มีเลขบัตร', detail: 'ช่องเลขบัตรในแถวนี้ว่าง' };
    case STATUS.SCIENTIFIC:
      return {
        label: 'Excel แปลงเป็น E+12',
        detail: 'ตั้งรูปแบบคอลัมน์ใน Excel เป็น Text แล้ว copy มาวางใหม่',
      };
    case STATUS.FORMAT:
      return {
        label: 'รูปแบบผิด',
        detail: /\D/.test(row.id)
          ? 'มีตัวอักษรที่ไม่ใช่ตัวเลข'
          : `ต้องมี 13 หลัก แต่พบ ${row.id.length} หลัก`,
      };
    case STATUS.CHECKSUM:
      return {
        label: 'ไม่ผ่านสูตรตรวจเลขบัตร',
        detail: `ตามสูตร หลักที่ 13 ควรเป็น ${expectedCheckDigit(row.id)} แต่เป็น ${row.id[12]} อาจพิมพ์ผิดหลักใดหลักหนึ่ง ตรวจกับบัตรหรือเอกสารต้นฉบับ`,
      };
    case STATUS.DUPLICATE:
      return { label: `ซ้ำกับแถว ${row.duplicateOf + 1}`, detail: 'เลขนี้มีอยู่แล้วด้านบน' };
    default:
      return { label: row.status, detail: '' };
  }
}
