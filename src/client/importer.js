// นำเข้าข้อมูลจากไฟล์ (.xlsx / .csv / .txt / .tsv) อ่านในเครื่องทั้งหมด ไม่ส่งไฟล์ไปที่ใด
// ผลลัพธ์เป็นตาราง (string[][]) แล้วแปลงเป็นข้อความคั่น tab ใส่กล่องวางข้อมูล เพื่อใช้ขั้นตอนเดิมทั้งหมด
import ExcelJS from 'exceljs';
import { EXPORT_CREATOR, EXPORT_SHEET_NAME } from './exporter.js';

export const MAX_FILE_BYTES = 15 * 1024 * 1024;

export function fileKind(name) {
  const ext = String(name).toLowerCase().split('.').pop();
  if (ext === 'xlsx' || ext === 'xlsm') return 'xlsx';
  if (ext === 'xls') return 'xls';
  if (ext === 'csv') return 'csv';
  if (ext === 'txt' || ext === 'tsv') return 'text';
  return 'unknown';
}

/** ถอดรหัสไฟล์ข้อความ: UTF-8 ก่อน ถ้าไม่ใช่ UTF-8 ให้ใช้ Windows-874 (CSV ภาษาไทยที่ Excel บน Windows บันทึก) */
export function decodeText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-874').decode(bytes);
  }
}

/** แยก CSV (รองรับ "..." ที่มีจุลภาค/ขึ้นบรรทัด/เครื่องหมายคำพูด) เดาตัวคั่นจากบรรทัดแรก: , ; หรือ tab */
export function parseCsv(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const delim = ['\t', ';', ','].reduce(
    (best, d) => (firstLine.split(d).length > firstLine.split(best).length ? d : best),
    ',',
  );
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return padRows(rows);
}

function padRows(rows) {
  const width = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((r) => (r.length < width ? [...r, ...Array(width - r.length).fill('')] : r));
}

/** ค่าในเซลล์ Excel → ข้อความ (ตัวเลขยาวเขียนเต็ม, เติม 0 ตามรูปแบบ 00000, วันที่เป็น YYYY-MM-DD) */
export function excelCellText(value, numFmt = '') {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    if (/^0+$/.test(numFmt) && Number.isInteger(value)) return String(value).padStart(numFmt.length, '0');
    return Number.isInteger(value) && Math.abs(value) < 1e21 ? BigInt(value).toString() : String(value);
  }
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map((t) => t.text).join('');
    if ('result' in value) return excelCellText(value.result, numFmt);
    if ('formula' in value || 'sharedFormula' in value) return '';
    if ('text' in value) return excelCellText(value.text, numFmt);
    if ('error' in value) return '';
  }
  return String(value);
}

/** อ่าน .xlsx: ใช้ชีตแรกที่มีข้อมูล */
export async function rowsFromXlsx(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  for (const ws of wb.worksheets) {
    if (ws.state && ws.state !== 'visible') continue;
    const rows = [];
    ws.eachRow({ includeEmpty: true }, (row) => {
      const cells = [];
      for (let c = 1; c <= ws.columnCount; c++) {
        const cell = row.getCell(c);
        cells.push(excelCellText(cell.value, cell.numFmt));
      }
      if (cells.some((v) => v.trim() !== '')) rows.push(cells);
    });
    if (rows.length) {
      // ตัดคอลัมน์ว่างท้ายตาราง
      let width = 0;
      for (const r of rows) for (let c = r.length - 1; c >= width; c--) if (r[c] !== '') { width = c + 1; break; }
      const isAppExport = wb.creator === EXPORT_CREATOR && ws.name === EXPORT_SHEET_NAME &&
        rows[0][0] === 'ลำดับ' && width >= 2 && rows.length > 1;
      if (!isAppExport) return { rows: rows.map((r) => r.slice(0, width)), sheet: ws.name };

      const [headers, ...body] = rows;
      const imageColumns = new Set(ws.getImages()
        .filter((image) => image.range.tl.row >= 1)
        .map((image) => Math.floor(image.range.tl.col)));
      const isImageColumn = (index, label) =>
        index >= 2 && headers[index] === label && body.every((row) => row[index] === '');
      const last = width - 1;
      // In QR + Barcode mode, the Barcode column may have no images (for example, Thai text).
      if (isImageColumn(last, 'Barcode') &&
        (imageColumns.has(last) || (isImageColumn(last - 1, 'QR Code') && imageColumns.has(last - 1)))) {
        width--;
      }
      if (isImageColumn(width - 1, 'QR Code') && imageColumns.has(width - 1)) width--;
      return { rows: rows.map((r) => r.slice(0, width)), sheet: ws.name, layout: { column: 1, hasHeader: true } };
    }
  }
  throw new Error('ไฟล์นี้ไม่มีข้อมูล');
}

/** ตาราง → ข้อความคั่น tab แบบเดียวกับที่ copy จาก Excel (เซลล์ที่มี tab/ขึ้นบรรทัด/" นำหน้า จะครอบด้วย "...") */
export function rowsToTsv(rows) {
  const cell = (v) => (/[\t\n\r]|^"/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(cell).join('\t')).join('\n');
}

/**
 * อ่านไฟล์ที่ผู้ใช้เลือก
 * @returns {Promise<{rows: string[][], sheet?: string, layout?: {column: number, hasHeader: boolean}}>}
 */
export async function readImportFile(file) {
  const kind = fileKind(file.name);
  if (kind === 'xls') throw new Error('ไฟล์ .xls แบบเก่ายังไม่รองรับ ให้เปิดใน Excel แล้วบันทึกเป็น .xlsx ก่อน');
  if (kind === 'unknown') throw new Error('รองรับเฉพาะไฟล์ .xlsx, .csv, .txt และ .tsv');
  if (file.size > MAX_FILE_BYTES) throw new Error('ไฟล์ใหญ่เกิน 15 MB ให้แบ่งไฟล์ให้เล็กลง');
  const buffer = await file.arrayBuffer();
  if (kind === 'xlsx') return rowsFromXlsx(buffer);
  const text = decodeText(new Uint8Array(buffer));
  const rows = kind === 'csv' ? parseCsv(text) : parseCsv(text.replace(/\r\n/g, '\n'));
  if (!rows.length) throw new Error('ไฟล์นี้ไม่มีข้อมูล');
  return { rows };
}
