// รายการที่ต้องแก้ไข เป็นข้อความคั่นด้วย tab สำหรับวางกลับใน Excel
import { STATUS } from './validator.js';
import { describeStatus } from './messages.js';

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ');
// เลขยาวเกิน 11 หลัก Excel จะแปลงเป็น E+ → ใส่ ' นำหน้าให้เป็นข้อความ (Excel ซ่อน ' ไว้)
const asText = (s) => (/^\d{12,}$/.test(s) ? `'${s}` : s);

export function problemsTsv(results) {
  const lines = ['แถว\tค่าที่วาง\tปัญหา\tวิธีแก้'];
  results.forEach((r, i) => {
    if (r.status === STATUS.VALID) return;
    const d = describeStatus(r);
    lines.push([i + 1, asText(clean(r.raw)), d.label, clean(d.detail)].join('\t'));
  });
  return lines.join('\n');
}
