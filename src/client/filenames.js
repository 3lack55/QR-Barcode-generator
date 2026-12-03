// ชื่อไฟล์ที่ดาวน์โหลด: ค่าเริ่มต้นเป็นวันเวลา ผู้ใช้ตั้งเองได้ และแยกหลายไฟล์ด้วยเลขลำดับ
// ไม่มี dependency เพื่อให้ทั้งหน้าเว็บและ export worker ใช้ได้

const pad2 = (n) => String(n).padStart(2, '0');

/** ชื่อเริ่มต้น เช่น qr-barcode_2026-12-03_1041 */
export function defaultBaseName(d = new Date()) {
  return `qr-barcode_${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}`;
}

export const MAX_NAME_LENGTH = 100;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/**
 * ทำให้ชื่อที่พิมพ์ใช้เป็นชื่อไฟล์ได้ทุกระบบ (ไม่รวมนามสกุล)
 * ตัดอักขระต้องห้ามของ Windows/macOS, นามสกุลที่พิมพ์มาเอง, จุดและช่องว่างท้ายชื่อ
 * คืน '' ถ้าไม่เหลืออะไร (ให้ใช้ชื่อเริ่มต้นแทน)
 */
export function cleanFileName(text, ext = '') {
  let name = String(text ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const e of ['xlsx', 'pdf', 'zip', ext].filter(Boolean)) {
    name = name.replace(new RegExp(`\\.${e}$`, 'i'), '');
  }
  name = Array.from(name).slice(0, MAX_NAME_LENGTH).join('').replace(/[. ]+$/, '').replace(/^[. ]+/, '');
  return RESERVED.test(name) ? `${name}_` : name;
}

/** ชื่อไฟล์ย่อยแบบเติมเลขลำดับ เช่น ชื่อ_01, ชื่อ_02 (เลข 0 นำหน้าให้เรียงถูก) */
export function numberedName(base, index, count) {
  const w = Math.max(2, String(count).length);
  return `${base}_${String(index + 1).padStart(w, '0')}`;
}

/**
 * ชื่อไฟล์ทั้งหมดของการดาวน์โหลดครั้งหนึ่ง
 * @param {{base?:string, custom?:string[], count:number, ext:string, when?:Date}} o
 *   base   ชื่อหลัก (ว่าง = วันเวลา)
 *   custom ชื่อที่ตั้งเองรายไฟล์ (ช่องว่าง = ชื่อหลัก + เลขลำดับ)
 * @returns {{files:string[], archive:string}} archive = ชื่อ .zip เมื่อมีหลายไฟล์
 */
export function exportNames({ base, custom = [], count, ext, when = new Date() }) {
  const main = cleanFileName(base, ext) || defaultBaseName(when);
  if (count <= 1) return { files: [`${main}.${ext}`], archive: '' };
  const used = new Set();
  const files = [];
  for (let i = 0; i < count; i++) {
    const wanted = cleanFileName(custom[i], ext) || numberedName(main, i, count);
    let name = wanted;
    // ชื่อซ้ำกันใน zip จะทับกัน จึงเติม (2), (3) ให้ไม่ซ้ำ (ไม่สนตัวพิมพ์เล็ก/ใหญ่ เหมือน Windows)
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${wanted} (${n})`;
    used.add(name.toLowerCase());
    files.push(`${name}.${ext}`);
  }
  return { files, archive: `${main}.zip` };
}

/** จำนวนแถวของแต่ละไฟล์ เมื่อแบ่ง total แถวเป็น parts ส่วนเท่า ๆ กัน (ตรงกับ splitRows) */
export function splitSizes(total, parts) {
  const n = Math.min(Math.max(1, Math.floor(parts) || 1), Math.max(1, total));
  const base = Math.floor(total / n);
  const extra = total % n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}
