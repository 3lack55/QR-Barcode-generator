// แยกข้อความที่ copy มาจาก Excel / Google Sheets (tab-separated) เป็นตาราง
import { normalizeId } from './validator.js';

const SCIENTIFIC_RE = /^\d+(\.\d+)?e\+?\d+$/i;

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
  const s = String(text ?? '');

  const endCell = () => {
    row.push(cell.trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c !== '')) rows.push(row);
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

  const width = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((r) => (r.length < width ? [...r, ...Array(width - r.length).fill('')] : r));
}

/**
 * เลขแถวสำหรับแสดงข้างกล่องวางข้อมูล (หนึ่งค่าต่อหนึ่งบรรทัด) ให้ตรงกับเลข "แถว" ในตารางผลตรวจ:
 * บรรทัดว่างและบรรทัดหัวตารางไม่มีเลข
 */
export function lineLabels(text, hasHeader) {
  let n = 0;
  let headerPending = hasHeader;
  return String(text ?? '')
    .split('\n')
    .map((line) => {
      if (!line.replace(/[\t\r ]/g, '')) return '';
      if (headerPending) {
        headerPending = false;
        return '';
      }
      return String(++n);
    });
}

/** เซลล์นี้ดูเหมือนเลขบัตร (13 หลัก หรือถูก Excel แปลงเป็น E+12) หรือไม่ */
export function looksLikeId(cell) {
  const v = normalizeId(cell);
  return /^\d{13}$/.test(v) || SCIENTIFIC_RE.test(v);
}

/** เดาคอลัมน์เลขบัตรจากจำนวนเซลล์ที่ดูเหมือนเลขบัตร */
export function guessIdColumn(rows) {
  if (!rows.length) return 0;
  let best = 0;
  let bestScore = 0;
  for (let c = 0; c < rows[0].length; c++) {
    const score = rows.reduce((n, r) => n + (looksLikeId(r[c]) ? 1 : 0), 0);
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}

/** แถวแรกเป็นหัวตาราง (เช่น "เลขบัตรประชาชน") หรือไม่ */
export function hasHeaderRow(rows, idCol) {
  if (rows.length < 2) return false;
  const first = normalizeId(rows[0][idCol]);
  if (!first || /^[\d.+eE]+$/.test(first)) return false;
  return rows.slice(1).some((r) => looksLikeId(r[idCol]));
}
