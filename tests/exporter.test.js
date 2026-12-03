import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { PNG } from 'pngjs';
import { exportRows, buildWorkbook, workbookBlob, exportFileName, splitRows, partFileName, zipFileName, zipBlob } from '../src/client/exporter.js';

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
  { raw: A, value: A, status: 'valid' },
  { raw: A, value: A, status: 'duplicate', duplicateOf: 0 },
  { raw: B, value: B, status: 'valid' },
];
const source = [
  ['สมชาย', 'ใจดี', A],
  ['สมหญิง', 'รักเรียน', A],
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

  it('exports every row when not skipping', () => {
    const rows = exportRows({ ...base, skipProblems: false, includeExtra: true });
    expect(rows.map((r) => r.no)).toEqual([1, 2, 3]);
    expect(rows[1].codes).toBeUndefined();
  });

  it('carries the extra columns only when asked', () => {
    expect(exportRows({ ...base, skipProblems: true, includeExtra: true })[0].extras).toEqual(['สมชาย', 'ใจดี']);
    expect(exportRows({ ...base, skipProblems: true, includeExtra: false })[0].extras).toEqual([]);
  });
});

describe('buildWorkbook', () => {
  async function roundTrip(opts) {
    const rows = exportRows({ results, source, extraCols: [0, 1], codes, skipProblems: false, includeExtra: true });
    const wb = await buildWorkbook(rows, { extraHeaders: ['ชื่อ', 'นามสกุล'], valueHeader: 'รหัส', hasQr: true, hasBarcode: true, ...opts });
    const buf = await (await workbookBlob(wb)).arrayBuffer();
    const back = new ExcelJS.Workbook();
    await back.xlsx.load(buf);
    return back.worksheets[0];
  }

  it('has no status column', async () => {
    const ws = await roundTrip();
    expect(ws.getRow(1).values).not.toContain('สถานะ');
    expect(ws.columnCount).toBe(6);
  });

  it('writes the header row in order', async () => {
    const ws = await roundTrip();
    expect(ws.getRow(1).values.slice(1)).toEqual(['ลำดับ', 'รหัส', 'ชื่อ', 'นามสกุล', 'QR Code', 'Barcode']);
  });

  it('uses "ข้อมูล" as the value column header when none is given', async () => {
    const rows = exportRows({ results, source, extraCols: [], codes, skipProblems: true, includeExtra: false });
    const wb = await buildWorkbook(rows, { extraHeaders: [], hasQr: true, hasBarcode: false });
    expect(wb.worksheets[0].getRow(1).values.slice(1)).toEqual(['ลำดับ', 'ข้อมูล', 'QR Code']);
  });

  it('stores the value as text so Excel never turns it into 1.10E+12', async () => {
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
      const { tl, br } = img.range;
      const topPx = tl.nativeRowOff / 9525;
      const heightPx = (br.nativeRowOff - tl.nativeRowOff) / 9525;
      expect(topPx).toBeCloseTo((rowPx - heightPx) / 2, 3);
    }
  });

  it('leaves out the QR column when exporting barcodes only', async () => {
    const ws = await roundTrip({ hasQr: false });
    expect(ws.getRow(1).values.slice(1)).toEqual(['ลำดับ', 'รหัส', 'ชื่อ', 'นามสกุล', 'Barcode']);
    expect(ws.getImages()).toHaveLength(2);
  });

  it('freezes the header row', async () => {
    const ws = await roundTrip();
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
  });

  it('writes both cell anchors and absolute picture positions and dimensions', async () => {
    const rows = exportRows({ results, source, extraCols: [0, 1], codes, skipProblems: true, includeExtra: true });
    const wb = await buildWorkbook(rows, { extraHeaders: ['ชื่อ', 'นามสกุล'], hasQr: true, hasBarcode: true });
    const file = await workbookBlob(wb);
    expect(file.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const drawing = await zip.file('xl/drawings/drawing1.xml').async('string');
    const anchors = [...drawing.matchAll(/<xdr:twoCellAnchor editAs="oneCell">(.*?)<\/xdr:twoCellAnchor>/g)];
    expect(anchors).toHaveLength(4);
    for (const [index, [, anchor]] of anchors.entries()) {
      const isQr = index % 2 === 0;
      const row = Math.floor(index / 2) + 1;
      const col = isQr ? 4 : 5;
      const img = isQr ? QR : BC;
      const colOff = Math.round((isQr ? 9 : 10.5) * 9525);
      const rowOff = isQr ? 79375 : 365125;
      const x = (isQr ? 434 : 602) * 9525 + colOff;
      const y = (22 + (row - 1) * 125) * 12700 + rowOff;
      const width = img.w * 9525;
      const height = img.h * 9525;
      expect(anchor).toContain(`<xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>${colOff}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${rowOff}</xdr:rowOff></xdr:from>`);
      expect(anchor).toContain(`<xdr:to><xdr:col>${col}</xdr:col><xdr:colOff>${colOff + width}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${rowOff + height}</xdr:rowOff></xdr:to>`);
      expect(anchor).toContain(`<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${width}" cy="${height}"/></a:xfrm>`);
    }
    expect(drawing).not.toContain('<a:off x="0" y="0"/>');
    for (const [index, image] of [QR, BC].entries()) {
      expect(await zip.file(`xl/media/image${index + 1}.png`).async('base64')).toBe(image.url.split(',')[1]);
    }
  });
});

it('exports all 2,500 rows and their codes into one workbook', async () => {
  const count = 2500;
  const results = Array.from({ length: count }, (_, i) => ({ value: `ITEM-${i}`, status: 'valid' }));
  const img = { url: pngDataUrl(4, 4), w: 4, h: 4 };
  const codes = new Map(results.map((_, i) => [i, { qr: img }]));
  const rows = exportRows({ results, source: results.map((r) => [r.value]), extraCols: [], codes, skipProblems: true, includeExtra: false });
  const wb = await buildWorkbook(rows, { extraHeaders: [], hasQr: true, hasBarcode: false });
  const ws = wb.getWorksheet(1);
  expect(ws.rowCount).toBe(count + 1);
  expect(ws.getRow(count + 1).getCell(2).value).toBe('ITEM-2499');
  expect(ws.getImages()).toHaveLength(count);
});

describe('splitting into several files', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ no: i + 1, value: `V${i}`, extras: [], codes: undefined }));

  it('splits rows into the requested number of parts, in order, keeping every row once', () => {
    const parts = splitRows(rows, 3);
    expect(parts.map((p) => p.length)).toEqual([4, 3, 3]);
    expect(parts.flat()).toEqual(rows);
  });

  it('never makes more parts than rows, and treats bad counts as one file', () => {
    expect(splitRows(rows.slice(0, 2), 5).map((p) => p.length)).toEqual([1, 1]);
    expect(splitRows(rows, 1)).toEqual([rows]);
    expect(splitRows(rows, 0)).toEqual([rows]);
    expect(splitRows(rows, NaN)).toEqual([rows]);
  });

  it('names part files so they sort correctly and shows the row range', () => {
    const d = new Date(2026, 11, 3, 10, 41);
    expect(partFileName(d, 0, 12, 1, 500)).toBe('qr-barcode_2026-12-03_1041_part01-of-12_rows1-500.xlsx');
    expect(partFileName(d, 11, 12, 5501, 6000)).toBe('qr-barcode_2026-12-03_1041_part12-of-12_rows5501-6000.xlsx');
    expect(zipFileName(d)).toBe('qr-barcode_2026-12-03_1041.zip');
  });

  it('packs several workbooks into one zip that opens back to the same files', async () => {
    const files = [
      { name: 'a.xlsx', blob: new Blob([new Uint8Array([1, 2, 3])]) },
      { name: 'b.xlsx', blob: new Blob([new Uint8Array([4, 5])]) },
    ];
    const zip = await zipBlob(files);
    const back = await JSZip.loadAsync(await zip.arrayBuffer());
    expect(Object.keys(back.files).sort()).toEqual(['a.xlsx', 'b.xlsx']);
    expect([...(await back.file('b.xlsx').async('uint8array'))]).toEqual([4, 5]);
  });
});
