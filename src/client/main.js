// หน้า Hello World ของเฟส 0 — จะถูกแทนที่ด้วยหน้าจริงในเฟส 1
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

const SAMPLE = '1101700230705'; // เลขตัวอย่างที่ checksum ถูกต้อง (ไม่ใช่ของบุคคลจริง)
const log = (m) => (document.getElementById('log').textContent += m + '\n');

const qrUrl = await QRCode.toDataURL(SAMPLE, { errorCorrectionLevel: 'M', width: 150, margin: 1 });
document.getElementById('qr').src = qrUrl;
JsBarcode('#bc', SAMPLE, { format: 'CODE128', height: 60, displayValue: true });
log('✔ สร้าง QR และ Barcode ได้');

document.getElementById('dl').addEventListener('click', async () => {
  try {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('ทดสอบ');
    ws.addRow(['เลขบัตร', 'QR']);
    ws.getCell('A2').value = SAMPLE;
    ws.getCell('A2').numFmt = '@';
    const img = wb.addImage({ base64: qrUrl, extension: 'png' });
    ws.addImage(img, { tl: { col: 1, row: 1 }, ext: { width: 100, height: 100 } });
    ws.getRow(2).height = 80;
    const buf = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'test-download.xlsx');
    log(`✔ เรียกดาวน์โหลดแล้ว (${buf.byteLength} bytes) — ตรวจว่าไฟล์ลงเครื่องจริงไหม`);
  } catch (e) {
    log('✖ ' + e.message);
  }
});
