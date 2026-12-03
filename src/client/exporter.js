// สร้างไฟล์ .xlsx ที่ฝังรูป QR และ Barcode (ทำงานใน browser)
import ExcelJS from 'exceljs';
import JSZip from 'jszip';

export const EXPORT_CREATOR = 'QR & Barcode Generator';
export const EXPORT_SHEET_NAME = 'QR & Barcode';

const PAD = 8; // ช่องว่างรอบรูปในเซลล์ (px)
const PX_PER_CHAR = 7; // ความกว้างคอลัมน์ Excel 1 หน่วย ≈ 7px
const PT_PER_PX = 0.75; // ความสูงแถวเป็น point

const pad2 = (n) => String(n).padStart(2, '0');

const stamp = (d) =>
  `qr-barcode_${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}`;

export function exportFileName(d = new Date()) {
  return `${stamp(d)}.xlsx`;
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
    if (qrCol >= 0 && r.codes?.qr) imgs.push([r.codes.qr, qrCol, qrW]);
    if (bcCol >= 0 && r.codes?.barcode) imgs.push([r.codes.barcode, bcCol, bcW]);

    // ความสูงแถว: พอดีรูปที่สูงสุด (แถวที่ไม่มีรูปใช้ความสูงปกติ)
    const rowPx = Math.max(28, ...imgs.map(([img]) => img.h + PAD * 2));
    row.height = Math.ceil(rowPx * PT_PER_PX);
    const exactRowPx = row.height / PT_PER_PX;

    // วางรูปกึ่งกลางเซลล์ทั้งแนวตั้งและแนวนอน (ตำแหน่งเป็นเศษส่วนของเซลล์)
    for (const [img, col, colImgW] of imgs) {
      const colPx = colImgW + PAD * 2;
      ws.addImage(imageId(img.url), {
        tl: { col: col + (colPx - img.w) / 2 / colPx, row: rowIndex + (exactRowPx - img.h) / 2 / exactRowPx },
        ext: { width: img.w, height: img.h },
        editAs: 'oneCell',
      });
    }
  }

  return wb;
}

function fixPictureDimensions(xml) {
  // ExcelJS 4.x emits a zero-size picture transform, which can make the image invisible in Quick Look.
  return xml.replace(/(<xdr:oneCellAnchor\b[^>]*>)([\s\S]*?)(<\/xdr:oneCellAnchor>)/g, (anchor, open, body, close) => {
    const dimensions = body.match(/<xdr:ext (cx="[1-9]\d*" cy="[1-9]\d*")\s*\/>/)?.[1];
    if (!dimensions || !body.includes('<a:ext cx="0" cy="0"/>')) return anchor;
    const picture = body.replace('<a:ext cx="0" cy="0"/>', `<a:ext ${dimensions}/>`);
    // editAs is a two-cell anchor attribute; a one-cell anchor already moves with its cell.
    return open.replace(/\seditAs="oneCell"/, '') + picture + close;
  });
}

/** สร้างไฟล์แล้วคืนเป็น Blob */
export async function workbookBlob(wb) {
  const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const buffer = await wb.xlsx.writeBuffer();
  if (!wb.worksheets.some((sheet) => sheet.getImages().length)) return new Blob([buffer], { type: mimeType });

  const zip = await JSZip.loadAsync(buffer);
  let changed = false;
  for (const drawing of zip.file(/^xl\/drawings\/drawing\d+\.xml$/)) {
    const original = await drawing.async('string');
    const fixed = fixPictureDimensions(original);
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
