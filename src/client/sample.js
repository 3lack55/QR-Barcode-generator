// ข้อมูลตัวอย่างสำหรับให้ผู้ใช้ลองระบบ
// เลขบัตรทั้งหมดสุ่มขึ้นใหม่ทุกครั้ง (checksum ถูก แต่ไม่ใช่ของบุคคลจริง) ชื่อเป็นชื่อสมมติ
import { expectedCheckDigit } from './validator.js';

const NAMES = [
  ['สมชาย', 'ใจดี'],
  ['สมหญิง', 'รักเรียน'],
  ['ประยุทธ', 'มั่นคง'],
  ['วันเพ็ญ', 'แสงทอง'],
  ['อนุชา', 'ศรีสุข'],
  ['กมลวรรณ', 'บุญมา'],
  ['ธนากร', 'พึ่งบุญ'],
  ['สุดารัตน์', 'คำดี'],
];

function randomId() {
  let s = String(1 + Math.floor(Math.random() * 8));
  for (let i = 0; i < 11; i++) s += Math.floor(Math.random() * 10);
  return s + expectedCheckDigit(s);
}

function dashed(id) {
  return `${id[0]}-${id.slice(1, 5)}-${id.slice(5, 10)}-${id.slice(10, 12)}-${id[12]}`;
}

/** ข้อความแบบเดียวกับที่ copy จาก Excel (มีหัวตาราง, มีบางแถวที่ผิดให้เห็นสถานะ) */
export function sampleText() {
  const ids = NAMES.map(randomId);
  const rows = NAMES.map(([first, last], i) => [first, last, ids[i]]);
  rows[1][2] = dashed(ids[1]); // มีขีด → ระบบตัดให้เอง
  const bad = ids[3].slice(0, 12) + ((Number(ids[3][12]) + 3) % 10);
  rows[3][2] = bad; // checksum ผิด
  rows[5][2] = ids[5].slice(0, 11); // ขาด 2 หลัก
  rows[7][2] = ids[0]; // ซ้ำกับแถว 1
  return [['ชื่อ', 'นามสกุล', 'เลขบัตรประชาชน'], ...rows].map((r) => r.join('\t')).join('\n');
}
