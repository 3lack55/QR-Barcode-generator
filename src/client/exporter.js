// สร้างไฟล์ .xlsx ที่ฝังรูป QR และ Barcode (ทำงานใน browser)
import ExcelJS from 'exceljs';
import { STATUS } from './validator.js';
import { describeStatus } from './messages.js';

const PAD = 8; // ช่องว่างรอบรูปในเซลล์ (px)
const PX_PER_CHAR = 7; // ความกว้างคอลัมน์ Excel 1 หน่วย ≈ 7px
const PT_PER_PX = 0.75; // ความสูงแถวเป็น point

const pad2 = (n) => String(n).padStart(2, '0');

export function exportFileName(d = new Date()) {
  return `qr-barcode_${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}.xlsx`;
}

/**
 * เตรียมแถวที่จะส่งออก
 * skipProblems = true → เฉพาะแถวที่สร้างรหัสแล้ว, false → ทุกแถวพร้อมสถานะ
 */
export function exportRows({ results, source, extraCols, codes, skipProblems, includeExtra }) {
  const rows = [];
  results.forEach((r, i) => {
    const c = codes.get(i);
    if (skipProblems && !c) return;
    const d = describeStatus(r);
    rows.push({
      no: i + 1,
      id: r.status === STATUS.EMPTY ? '' : r.id,
      extras: includeExtra ? extraCols.map((col) => source[i][col] ?? '') : [],
      codes: c,
      status: d.detail ? `${d.label}: ${d.detail}` : d.label,
    });
  });
  return rows;
}

/**
 * @param rows ผลจาก exportRows
 * @param {{extraHeaders:string[], hasQr:boolean, hasBarcode:boolean}} opts
 * @param {(done:number,total:number)=>void} [onProgress] เรียกทุก ~100 แถว และคืนเวลาให้หน้าจอ
 */
export async function buildWorkbook(rows, { extraHeaders, hasQr, hasBarcode }, onProgress) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'QR & Barcode Generator';
  wb.created = new Date();
  const ws = wb.addWorksheet('QR & Barcode', { views: [{ state: 'frozen', ySplit: 1 }] });

  const extras = rows[0]?.extras.length ? extraHeaders : [];
  const headers = ['ลำดับ', 'เลขบัตรประชาชน', ...extras];
  const qrCol = hasQr ? headers.push('QR Code') - 1 : -1;
  const bcCol = hasBarcode ? headers.push('Barcode') - 1 : -1;
  headers.push('สถานะ');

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
  ws.getColumn(headers.length).width = 40;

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
    const values = [r.no, r.id, ...r.extras];
    if (qrCol >= 0) values.push('');
    if (bcCol >= 0) values.push('');
    values.push(r.status);
    const row = ws.addRow(values);
    row.alignment = { vertical: 'middle', wrapText: true };
    row.getCell(2).numFmt = '@';
    row.getCell(2).value = r.id; // บังคับเป็นข้อความ ไม่ให้ Excel แปลงเป็น 1.10E+12

    const rowIndex = k + 1; // 0-based ของ ExcelJS (แถว 0 = หัวตาราง)
    const imgs = [];
    if (qrCol >= 0 && r.codes?.qr) imgs.push([r.codes.qr, qrCol, qrW]);
    if (bcCol >= 0 && r.codes?.barcode) imgs.push([r.codes.barcode, bcCol, bcW]);

    // ความสูงแถว: พอดีรูปที่สูงสุด หรือพอดีข้อความสถานะที่ตัดบรรทัด (~38 ตัวอักษร/บรรทัด)
    const textLines = Math.max(1, Math.ceil(r.status.length / 38));
    const textPx = textLines * 20 + PAD;
    const rowPx = Math.max(textPx, ...imgs.map(([img]) => img.h + PAD * 2));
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

/** สร้างไฟล์แล้วคืนเป็น Blob */
export async function workbookBlob(wb) {
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
