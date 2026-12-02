import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { PNG } from 'pngjs';
import { exportRows, buildWorkbook, exportFileName } from '../src/client/exporter.js';

const A = '1101700230708';
const B = '1234567890121';

function pngDataUrl(w, h) {
  const png = new PNG({ width: w, height: h });
  png.data.fill(255);
  return `data:image/png;base64,${PNG.sync.write(png).toString('base64')}`;
}

const QR = { url: pngDataUrl(150, 150), w: 150, h: 150 };
const BC = { url: pngDataUrl(280, 90), w: 280, h: 90 };

const results = [
  { raw: A, id: A, status: 'valid' },
  { raw: '1101700230705', id: '1101700230705', status: 'checksum' },
  { raw: B, id: B, status: 'valid' },
];
const source = [
  ['สมชาย', 'ใจดี', A],
  ['สมหญิง', 'รักเรียน', '1101700230705'],
  ['วันเพ็ญ', 'แสงทอง', B],
];
const codes = new Map([
  [0, { qr: QR, barcode: BC }],
  [2, { qr: QR, barcode: BC }],
]);

describe('exportFileName', () => {
  it('uses qr-barcode_YYYY-MM-DD_HHmm.xlsx', () => {
    expect(exportFileName(new Date(2026, 11, 2, 9, 5))).toBe('qr-barcode_2026-12-02_0905.xlsx');
  });
});

describe('exportRows', () => {
  const base = { results, source, extraCols: [0, 1], codes };

  it('exports only rows with codes when skipping problems', () => {
    const rows = exportRows({ ...base, skipProblems: true, includeExtra: true });
    expect(rows.map((r) => r.no)).toEqual([1, 3]);
  });

  it('exports every row, with status text, when not skipping', () => {
    const rows = exportRows({ ...base, skipProblems: false, includeExtra: true });
    expect(rows.map((r) => r.no)).toEqual([1, 2, 3]);
    expect(rows[1].codes).toBeUndefined();
    expect(rows[1].status).toContain('เลขตรวจสอบไม่ตรง');
  });

  it('carries the extra columns only when asked', () => {
    expect(exportRows({ ...base, skipProblems: true, includeExtra: true })[0].extras).toEqual(['สมชาย', 'ใจดี']);
    expect(exportRows({ ...base, skipProblems: true, includeExtra: false })[0].extras).toEqual([]);
  });
});

describe('buildWorkbook', () => {
  async function roundTrip(opts) {
    const rows = exportRows({ results, source, extraCols: [0, 1], codes, skipProblems: false, includeExtra: true });
    const wb = await buildWorkbook(rows, { extraHeaders: ['ชื่อ', 'นามสกุล'], hasQr: true, hasBarcode: true, ...opts });
    const buf = await wb.xlsx.writeBuffer();
    const back = new ExcelJS.Workbook();
    await back.xlsx.load(buf);
    return back.worksheets[0];
  }

  it('writes the header row in order', async () => {
    const ws = await roundTrip();
    expect(ws.getRow(1).values.slice(1)).toEqual(['ลำดับ', 'เลขบัตรประชาชน', 'ชื่อ', 'นามสกุล', 'QR Code', 'Barcode', 'สถานะ']);
  });

  it('stores the id as text so Excel never turns it into 1.10E+12', async () => {
    const ws = await roundTrip();
    const cell = ws.getCell('B2');
    expect(cell.value).toBe(A);
    expect(typeof cell.value).toBe('string');
    expect(cell.numFmt).toBe('@');
  });

  it('embeds one QR and one barcode image per row that has codes', async () => {
    const ws = await roundTrip();
    const images = ws.getImages();
    expect(images).toHaveLength(4);
    // rows 2 and 4 in the sheet (data rows 1 and 3)
    const rowsWithImages = [...new Set(images.map((i) => Math.floor(i.range.tl.nativeRow)))].sort();
    expect(rowsWithImages).toEqual([1, 3]);
  });

  it('makes rows tall enough and image columns wide enough for the images', async () => {
    const ws = await roundTrip();
    expect(ws.getRow(2).height).toBeGreaterThanOrEqual(150 * 0.75);
    expect(ws.getColumn(5).width * 7).toBeGreaterThanOrEqual(150);
    expect(ws.getColumn(6).width * 7).toBeGreaterThanOrEqual(280);
  });

  it('centers each image vertically in its row', async () => {
    const ws = await roundTrip();
    const rowPx = ws.getRow(2).height / 0.75;
    for (const img of ws.getImages().filter((i) => Math.floor(i.range.tl.nativeRow) === 1)) {
      const h = img.range.ext.height;
      const topPx = (img.range.tl.row - 1) * rowPx;
      expect(Math.abs(topPx - (rowPx - h) / 2)).toBeLessThan(3);
    }
  });

  it('gives text-only rows enough height for wrapped status text', async () => {
    const ws = await roundTrip();
    expect(ws.getRow(3).height).toBeGreaterThanOrEqual(30); // checksum row: long status, 2+ lines
  });

  it('leaves out the QR column when exporting barcodes only', async () => {
    const ws = await roundTrip({ hasQr: false });
    expect(ws.getRow(1).values.slice(1)).toEqual(['ลำดับ', 'เลขบัตรประชาชน', 'ชื่อ', 'นามสกุล', 'Barcode', 'สถานะ']);
    expect(ws.getImages()).toHaveLength(2);
  });

  it('freezes the header row', async () => {
    const ws = await roundTrip();
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
  });
});
