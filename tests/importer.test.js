import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { PNG } from 'pngjs';
import { parseCsv, rowsToTsv, excelCellText, decodeText, rowsFromXlsx, fileKind } from '../src/client/importer.js';
import { parseTable } from '../src/client/parser.js';
import { buildWorkbook } from '../src/client/exporter.js';

describe('fileKind', () => {
  it('recognises supported extensions, case-insensitively', () => {
    expect(fileKind('a.xlsx')).toBe('xlsx');
    expect(fileKind('A.CSV')).toBe('csv');
    expect(fileKind('list.txt')).toBe('text');
    expect(fileKind('list.tsv')).toBe('text');
  });

  it('flags old .xls and unknown types', () => {
    expect(fileKind('old.xls')).toBe('xls');
    expect(fileKind('photo.png')).toBe('unknown');
  });
});

describe('parseCsv', () => {
  it('splits comma-separated rows', () => {
    expect(parseCsv('a,b\nc,d')).toEqual([['a', 'b'], ['c', 'd']]);
  });

  it('detects semicolon and tab delimiters', () => {
    expect(parseCsv('a;b\nc;d')).toEqual([['a', 'b'], ['c', 'd']]);
    expect(parseCsv('a\tb\nc\td')).toEqual([['a', 'b'], ['c', 'd']]);
  });

  it('handles quoted fields with commas, quotes and newlines', () => {
    expect(parseCsv('"a,1","say ""hi""","x\ny"\nz,w,v')).toEqual([['a,1', 'say "hi"', 'x\ny'], ['z', 'w', 'v']]);
  });

  it('handles CRLF and drops blank lines', () => {
    expect(parseCsv('a,b\r\n\r\nc,d\r\n')).toEqual([['a', 'b'], ['c', 'd']]);
  });

  it('keeps a single column of values', () => {
    expect(parseCsv('SKU-1\nSKU-2')).toEqual([['SKU-1'], ['SKU-2']]);
  });
});

describe('decodeText', () => {
  it('decodes UTF-8 and strips the BOM', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('รหัส,A')]);
    expect(decodeText(bytes)).toBe('รหัส,A');
  });

  it('falls back to Windows-874 (Thai Excel CSV) when the bytes are not valid UTF-8', () => {
    // "รหัส" in TIS-620 / Windows-874
    const bytes = new Uint8Array([0xc3, 0xcb, 0xd1, 0xca]);
    expect(decodeText(bytes)).toBe('รหัส');
  });
});

describe('excelCellText', () => {
  it('writes long numbers in full, never as 1.1E+12', () => {
    expect(excelCellText(1101700230708, 'General')).toBe('1101700230708');
  });

  it('restores leading zeros from a zero-padded number format', () => {
    expect(excelCellText(42, '00000')).toBe('00042');
  });

  it('formats dates as YYYY-MM-DD', () => {
    expect(excelCellText(new Date(Date.UTC(2026, 11, 2)), 'd/m/yyyy')).toBe('2026-12-02');
  });

  it('reads formula results, rich text and hyperlinks as text', () => {
    expect(excelCellText({ formula: 'A1&"x"', result: 'Ax' })).toBe('Ax');
    expect(excelCellText({ richText: [{ text: 'ab' }, { text: 'c' }] })).toBe('abc');
    expect(excelCellText({ text: 'เว็บ', hyperlink: 'https://x.y' })).toBe('เว็บ');
  });

  it('turns empty cells and booleans into text', () => {
    expect(excelCellText(null)).toBe('');
    expect(excelCellText(true)).toBe('TRUE');
  });
});

describe('rowsFromXlsx', () => {
  async function xlsx(build) {
    const wb = new ExcelJS.Workbook();
    build(wb);
    return wb.xlsx.writeBuffer();
  }

  it('reads the first sheet with data, keeping long numbers and padded zeros', async () => {
    const buf = await xlsx((wb) => {
      wb.addWorksheet('ว่าง');
      const ws = wb.addWorksheet('สินค้า');
      ws.addRow(['รหัส', 'ชื่อ']);
      ws.addRow([1101700230708, 'ก']);
      const r = ws.addRow([42, 'ข']);
      r.getCell(1).numFmt = '00000';
    });
    const { rows, sheet } = await rowsFromXlsx(buf);
    expect(sheet).toBe('สินค้า');
    expect(rows).toEqual([['รหัส', 'ชื่อ'], ['1101700230708', 'ก'], ['00042', 'ข']]);
  });

  it('fills gaps so every row has the same width and skips empty rows', async () => {
    const buf = await xlsx((wb) => {
      const ws = wb.addWorksheet('S');
      ws.getCell('A1').value = 'a';
      ws.getCell('C1').value = 'c';
      ws.getCell('A3').value = 'x';
    });
    const { rows } = await rowsFromXlsx(buf);
    expect(rows).toEqual([['a', '', 'c'], ['x', '', '']]);
  });

  it.each([
    { hasQr: true, hasBarcode: true, barcodeImage: true },
    { hasQr: true, hasBarcode: true, barcodeImage: false },
    { hasQr: true, hasBarcode: false, barcodeImage: false },
    { hasQr: false, hasBarcode: true, barcodeImage: true },
  ])('reimports app exports as data with the original code column ($hasQr / $hasBarcode / $barcodeImage)', async ({
    hasQr, hasBarcode, barcodeImage,
  }) => {
    const png = PNG.sync.write(new PNG({ width: 1, height: 1 }));
    const image = { url: `data:image/png;base64,${png.toString('base64')}`, w: 1, h: 1 };
    const codes = { qr: hasQr ? image : undefined, barcode: barcodeImage ? image : undefined };
    const wb = await buildWorkbook([{ no: 3, value: '000123', extras: ['keep'], codes }], {
      extraHeaders: ['QR Code'], valueHeader: 'Product', hasQr, hasBarcode,
    });
    expect(await rowsFromXlsx(await wb.xlsx.writeBuffer())).toEqual({
      rows: [['ลำดับ', 'Product', 'QR Code'], ['3', '000123', 'keep']],
      sheet: 'QR & Barcode',
      layout: { column: 1, hasHeader: true },
    });
  });

  it('keeps similarly named columns when the workbook came from elsewhere', async () => {
    const buf = await xlsx((wb) => {
      const ws = wb.addWorksheet('QR & Barcode');
      ws.addRow(['ลำดับ', 'Product', 'QR Code', 'Barcode']);
      ws.addRow([1, '000123', '', '']);
    });
    expect(await rowsFromXlsx(buf)).toEqual({
      rows: [['ลำดับ', 'Product', 'QR Code', 'Barcode'], ['1', '000123', '', '']],
      sheet: 'QR & Barcode',
    });
  });

  it('throws a Thai message when the workbook has no data', async () => {
    const buf = await xlsx((wb) => wb.addWorksheet('S'));
    await expect(rowsFromXlsx(buf)).rejects.toThrow('ไม่มีข้อมูล');
  });
});

describe('rowsToTsv', () => {
  it('round-trips through the paste parser, including tabs, newlines and quotes in cells', () => {
    const rows = [['a', 'b\tc'], ['line1\nline2', '"quoted"'], ['x', '']];
    expect(parseTable(rowsToTsv(rows))).toEqual(rows);
  });
});
