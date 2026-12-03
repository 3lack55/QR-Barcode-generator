// แยกข้อความที่ copy มาจาก Excel / Google Sheets (tab-separated) เป็นตาราง
import { normalizeValue } from './validator.js';

/**
 * แยกข้อความเป็นแถว/คอลัมน์ รองรับเซลล์ที่ Excel ครอบด้วย "..." (มี newline/tab/quote ข้างใน)
 * @param {string} text
 * @returns {string[][]} ทุกแถวมีจำนวนคอลัมน์เท่ากัน, ตัดแถวว่างทิ้ง
 */
export function parseTable(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let i = 0;
  let width = 0;
  const s = String(text ?? '');

  const endCell = () => {
    row.push(cell.trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c !== '')) {
      rows.push(row);
      width = Math.max(width, row.length);
    }
    row = [];
  };

  while (i < s.length) {
    const ch = s[i];
    // เซลล์ที่ขึ้นต้นด้วย " (ไม่นับช่องว่างนำหน้า) คือเซลล์แบบ quoted
    if (ch === '"' && cell.trim() === '') {
      cell = '';
      i++;
      while (i < s.length) {
        if (s[i] === '"') {
          if (s[i + 1] === '"') {
            cell += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        cell += s[i++];
      }
      continue;
    }
    if (ch === '\t') endCell();
    else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
    i++;
  }
  endRow();

  return rows.map((r) => (r.length < width ? [...r, ...Array(width - r.length).fill('')] : r));
}

/**
 * เลขแถวสำหรับแสดงข้างกล่องวางข้อมูล (หนึ่งค่าต่อหนึ่งบรรทัด) ให้ตรงกับเลข "แถว" ในตารางผลตรวจ:
 * บรรทัดว่างและบรรทัดหัวตารางไม่มีเลข
 */
export function lineLabels(text, hasHeader) {
  return inputLineInfo(text, hasHeader).labels;
}

export function inputLineInfo(text, hasHeader) {
  let n = 0;
  let offset = 0;
  let header = null;
  const labels = String(text ?? '').split('\n').map((line, index) => {
    const start = offset;
    offset += line.length + 1;
    if (!/[^\t\r ]/.test(line)) return '';
    if (hasHeader && !header) {
      header = { index, start, end: start + line.length, text: line };
      return '';
    }
    return String(++n);
  });
  return { labels, header, digits: String(n).length };
}

/** คอลัมน์เริ่มต้น: คอลัมน์แรกที่มีข้อมูล */
export function guessColumn(rows) {
  if (!rows.length) return 0;
  for (let c = 0; c < rows[0].length; c++) {
    if (rows.some((r) => normalizeValue(r[c]))) return c;
  }
  return 0;
}

const HEADER_WORDS = /รหัส|เลข|ชื่อ|หมายเลข|ข้อมูล|ลำดับ|^(code|id|no\.?|sku|name|number|serial|barcode|qr|url|link)\b/i;
const NUMBER_LIKE = /^[\d.,\-+\s]+$/;

/**
 * แถวแรกเป็นหัวตารางหรือไม่ (เดาให้ ผู้ใช้แก้ได้):
 * มีคำที่มักใช้เป็นหัวตาราง หรือเป็นข้อความทั้งที่แถวอื่นส่วนใหญ่เป็นตัวเลข
 */
export function hasHeaderRow(rows, col) {
  if (rows.length < 2) return false;
  const first = normalizeValue(rows[0][col]);
  if (!first) return false;
  if (/\d/.test(first)) return false; // A value such as SKU-001 is data even when it starts with a header word.
  if (HEADER_WORDS.test(first)) return true;
  if (NUMBER_LIKE.test(first)) return false;
  const rest = rows.slice(1).map((r) => normalizeValue(r[col])).filter(Boolean);
  const numeric = rest.filter((v) => NUMBER_LIKE.test(v)).length;
  return rest.length > 0 && numeric / rest.length >= 0.8;
}
