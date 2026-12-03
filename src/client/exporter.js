// สร้างไฟล์ .xlsx ที่ฝังรูป QR และ Barcode (ทำงานใน browser)
import ExcelJS from 'exceljs';
import JSZip from 'jszip';

export const EXPORT_CREATOR = 'QR & Barcode Generator';
export const EXPORT_SHEET_NAME = 'QR & Barcode';

const PAD = 8; // ช่องว่างรอบรูปในเซลล์ (px)
const PX_PER_CHAR = 7; // ความกว้างคอลัมน์ Excel 1 หน่วย ≈ 7px
const PT_PER_PX = 0.75; // ความสูงแถวเป็น point
const EMU_PER_PX = 9525; // DrawingML uses EMUs for picture offsets and dimensions at 96 dpi.

const pad2 = (n) => String(n).padStart(2, '0');

const stamp = (d) =>
  `qr-barcode_${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}`;

export function exportFileName(d = new Date()) {
  return `${stamp(d)}.xlsx`;
}

export function pdfFileName(d = new Date()) {
  return `${stamp(d)}.pdf`;
}

/** ชื่อไฟล์ย่อยเมื่อแยกไฟล์: เลขส่วนเติม 0 ให้เรียงถูก และบอกช่วงแถว เช่น _part01-of-12_rows1-500.xlsx */
export function partFileName(d, index, count, firstRow, lastRow) {
  const w = Math.max(2, String(count).length);
  const p = (n) => String(n).padStart(w, '0');
  return `${stamp(d)}_part${p(index + 1)}-of-${p(count)}_rows${firstRow}-${lastRow}.xlsx`;
}

export function zipFileName(d = new Date()) {
  return `${stamp(d)}.zip`;
}

/** แบ่งแถวเป็น parts ส่วนเท่า ๆ กันตามลำดับ (ไม่เกินจำนวนแถว, ค่าผิด = ไฟล์เดียว) */
export function splitRows(rows, parts) {
  const n = Math.min(Math.max(1, Math.floor(parts) || 1), Math.max(1, rows.length));
  if (n === 1) return [rows];
  const out = [];
  const base = Math.floor(rows.length / n);
  const extra = rows.length % n; // ส่วนแรก ๆ ได้เพิ่มคนละ 1 แถว
  let start = 0;
  for (let i = 0; i < n; i++) {
    const size = base + (i < extra ? 1 : 0);
    out.push(rows.slice(start, start + size));
    start += size;
  }
  return out;
}

/**
 * รวมหลายไฟล์เป็น .zip ไฟล์เดียว (xlsx บีบอัดอยู่แล้ว จึงเก็บแบบไม่บีบซ้ำ เร็วกว่า)
 * @param {{name:string, blob:Blob}[]} files
 * @param {(percent:number)=>void} [onProgress]
 */
export async function zipBlob(files, onProgress) {
  const zip = new JSZip();
  for (const f of files) zip.file(f.name, f.blob.arrayBuffer());
  return zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' }, (m) => onProgress?.(m.percent));
}

/**
 * เตรียมแถวที่จะส่งออก
 * skipProblems = true → เฉพาะแถวที่สร้างรหัสแล้ว, false → ทุกแถว (แถวที่ไม่มีรหัสจะว่างในช่องรูป)
 */
export function exportRows({ results, source, extraCols, codes, skipProblems, includeExtra }) {
  const rows = [];
  results.forEach((r, i) => {
    const c = codes.get(i);
    if (skipProblems && !c) return;
    rows.push({
      no: i + 1,
      value: r.value,
      extras: includeExtra ? extraCols.map((col) => source[i][col] ?? '') : [],
      codes: c,
    });
  });
  return rows;
}

/**
 * @param rows ผลจาก exportRows
 * @param {{extraHeaders:string[], hasQr:boolean, hasBarcode:boolean}} opts
 * @param {(done:number,total:number)=>void} [onProgress] เรียกทุก ~100 แถว และคืนเวลาให้หน้าจอ
 */
export async function buildWorkbook(rows, { extraHeaders, valueHeader, hasQr, hasBarcode }, onProgress) {
  const wb = new ExcelJS.Workbook();
  wb.creator = EXPORT_CREATOR;
  wb.created = new Date();
  const ws = wb.addWorksheet(EXPORT_SHEET_NAME, { views: [{ state: 'frozen', ySplit: 1 }] });

  const extras = rows[0]?.extras.length ? extraHeaders : [];
  const headers = ['ลำดับ', valueHeader || 'ข้อมูล', ...extras];
  const qrCol = hasQr ? headers.push('QR Code') - 1 : -1;
  const bcCol = hasBarcode ? headers.push('Barcode') - 1 : -1;

  const header = ws.addRow(headers);
  header.font = { bold: true };
  header.alignment = { vertical: 'middle' };
  header.height = 22;

  // ขนาดรูปใหญ่สุดของแต่ละชนิด → ใช้ตั้งความกว้างคอลัมน์
  let qrW = 0;
  let bcW = 0;
  for (const r of rows) {
    if (r.codes?.qr) qrW = Math.max(qrW, r.codes.qr.w);
    if (r.codes?.barcode) bcW = Math.max(bcW, r.codes.barcode.w);
  }

  ws.getColumn(1).width = 8;
  ws.getColumn(2).width = 18;
  ws.getColumn(2).numFmt = '@';
  extras.forEach((_, k) => (ws.getColumn(3 + k).width = 18));
  if (qrCol >= 0) ws.getColumn(qrCol + 1).width = Math.ceil((qrW + PAD * 2) / PX_PER_CHAR);
  if (bcCol >= 0) ws.getColumn(bcCol + 1).width = Math.ceil((bcW + PAD * 2) / PX_PER_CHAR);

  const images = new Map(); // data URL → image id (ไม่ฝังรูปซ้ำ)
  const imageId = (url) => {
    if (!images.has(url)) images.set(url, wb.addImage({ base64: url, extension: 'png' }));
    return images.get(url);
  };

  for (let k = 0; k < rows.length; k++) {
    const r = rows[k];
    if (onProgress && k % 100 === 0) {
      onProgress(k, rows.length);
      await new Promise((res) => setTimeout(res, 0));
    }
    const values = [r.no, r.value, ...r.extras];
    if (qrCol >= 0) values.push('');
    if (bcCol >= 0) values.push('');
    const row = ws.addRow(values);
    row.alignment = { vertical: 'middle', wrapText: true };
    row.getCell(2).numFmt = '@';
    row.getCell(2).value = r.value; // บังคับเป็นข้อความ ไม่ให้ Excel แปลงเป็น 1.10E+12 หรือตัดเลข 0 นำหน้า

    const rowIndex = k + 1; // 0-based ของ ExcelJS (แถว 0 = หัวตาราง)
    const imgs = [];
    if (qrCol >= 0 && r.codes?.qr) imgs.push([r.codes.qr, qrCol]);
    if (bcCol >= 0 && r.codes?.barcode) imgs.push([r.codes.barcode, bcCol]);

    // ความสูงแถว: พอดีรูปที่สูงสุด (แถวที่ไม่มีรูปใช้ความสูงปกติ)
    const rowPx = Math.max(28, ...imgs.map(([img]) => img.h + PAD * 2));
    row.height = Math.ceil(rowPx * PT_PER_PX);
    const exactRowPx = row.height / PT_PER_PX;

    // Both corners stay inside the picture's cell, as in an Excel two-cell anchor.
    for (const [img, col] of imgs) {
      const colPx = columnPixels(ws, col + 1);
      const tl = {
        nativeCol: col,
        nativeRow: rowIndex,
        nativeColOff: Math.round((colPx - img.w) * EMU_PER_PX / 2),
        nativeRowOff: Math.round((exactRowPx - img.h) * EMU_PER_PX / 2),
      };
      ws.addImage(imageId(img.url), {
        tl,
        br: {
          ...tl,
          nativeColOff: tl.nativeColOff + img.w * EMU_PER_PX,
          nativeRowOff: tl.nativeRowOff + img.h * EMU_PER_PX,
        },
        editAs: 'oneCell',
      });
    }
  }

  return wb;
}

function columnPixels(sheet, index) {
  const column = sheet.getColumn(index);
  if (column.hidden) return 0;
  const width = column.width ?? sheet.properties.defaultColWidth;
  if (width == null) return 64;
  return Math.floor((width + Math.floor(128 / PX_PER_CHAR) / 256) * PX_PER_CHAR);
}

function cellStart(offsets, index, cellSize) {
  for (let i = offsets.length - 1; i < index; i++) offsets.push(offsets[i] + cellSize(i + 1));
  return offsets[index];
}

function fixPictureTransforms(xml, sheet, images) {
  const columnOffsets = [0];
  const rowOffsets = [0];
  const columnSize = (index) => columnPixels(sheet, index) * EMU_PER_PX;
  const rowSize = (index) => {
    const row = sheet.getRow(index);
    return row.hidden ? 0 : Math.round((row.height ?? sheet.properties.defaultRowHeight ?? 15) / PT_PER_PX * EMU_PER_PX);
  };
  const position = (marker) => ({
    x: cellStart(columnOffsets, marker.nativeCol, columnSize) + marker.nativeColOff,
    y: cellStart(rowOffsets, marker.nativeRow, rowSize) + marker.nativeRowOff,
  });

  let imageIndex = 0;
  // ExcelJS 4.x emits a zero position and extent. Keep the transform and cell anchors in agreement.
  return xml.replace(/(<xdr:(oneCellAnchor|twoCellAnchor)\b[^>]*>)([\s\S]*?)(<\/xdr:\2>)/g, (anchor, open, kind, body, close) => {
    if (!body.includes('<xdr:pic>')) return anchor;
    const range = images[imageIndex++]?.range;
    if (!range) return anchor;
    const start = position(range.tl);
    const end = range.br && position(range.br);
    const width = end ? end.x - start.x : Math.round(range.ext?.width * EMU_PER_PX);
    const height = end ? end.y - start.y : Math.round(range.ext?.height * EMU_PER_PX);
    if (!(width > 0 && height > 0)) return anchor;
    const picture = body.replace(
      '<a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></a:xfrm>',
      `<a:xfrm><a:off x="${start.x}" y="${start.y}"/><a:ext cx="${width}" cy="${height}"/></a:xfrm>`,
    );
    const tag = kind === 'oneCellAnchor' ? open.replace(/\seditAs="oneCell"/, '') : open;
    return tag + picture + close;
  });
}

/** สร้างไฟล์แล้วคืนเป็น Blob */
export async function workbookBlob(wb) {
  const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const buffer = await wb.xlsx.writeBuffer();
  const drawings = wb.worksheets.map((sheet) => ({ sheet, images: sheet.getImages() })).filter(({ images }) => images.length);
  if (!drawings.length) return new Blob([buffer], { type: mimeType });

  const zip = await JSZip.loadAsync(buffer);
  let changed = false;
  // ExcelJS numbers drawings in workbook order, skipping worksheets with no pictures.
  for (const [index, { sheet, images }] of drawings.entries()) {
    const drawing = zip.file(`xl/drawings/drawing${index + 1}.xml`);
    if (!drawing) continue;
    const original = await drawing.async('string');
    const fixed = fixPictureTransforms(original, sheet, images);
    if (original !== fixed) {
      zip.file(drawing.name, fixed);
      changed = true;
    }
  }
  // Reuse the existing DEFLATE streams for all unchanged workbook entries.
  return changed
    ? zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType })
    : new Blob([buffer], { type: mimeType });
}
