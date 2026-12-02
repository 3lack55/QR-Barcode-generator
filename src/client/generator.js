// สร้างภาพ QR และ Barcode เป็น PNG data URL (ทำงานใน browser ทั้งหมด)
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { barcodeOptions } from './codes.js';

const QR_MARGIN = 4; // ขอบเงียบ 4 โมดูลตามมาตรฐาน QR

/**
 * วาด QR เป็นพิกเซล RGBA เอง: ใช้จำนวนพิกเซลต่อโมดูลเป็นจำนวนเต็ม ขอบจึงคมเสมอ
 * (สแกนง่ายกว่าและพิมพ์ชัดกว่าการย่อ/ขยายภาพ) และเร็วกว่า QRCode.toDataURL
 */
export function qrImage(id, preset) {
  const { size, data: bits } = QRCode.create(id, { errorCorrectionLevel: 'M' }).modules;
  const modulesWithMargin = size + QR_MARGIN * 2;
  // อย่างน้อย 3px ต่อโมดูลให้สแกนได้ (ข้อมูลยาวมากภาพจะใหญ่กว่าขนาดที่ตั้งไว้)
  const scale = Math.max(3, Math.floor(preset.qr / modulesWithMargin));
  const width = modulesWithMargin * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let my = 0; my < size; my++) {
    for (let mx = 0; mx < size; mx++) {
      if (!bits[my * size + mx]) continue;
      const x0 = (mx + QR_MARGIN) * scale;
      const y0 = (my + QR_MARGIN) * scale;
      for (let y = y0; y < y0 + scale; y++) {
        let i = (y * width + x0) * 4;
        for (let x = 0; x < scale; x++, i += 4) data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
  }
  return { width, modulesWithMargin, data };
}

/** @returns {{url:string,w:number,h:number}} */
export function makeQr(id, preset, canvas = document.createElement('canvas')) {
  const img = qrImage(id, preset);
  canvas.width = canvas.height = img.width;
  canvas.getContext('2d').putImageData(new ImageData(img.data, img.width, img.width), 0, 0);
  return { url: canvas.toDataURL('image/png'), w: img.width, h: img.width };
}

/** Barcode Code 128 วาดลง canvas แล้วแปลงเป็น PNG  @returns {{url:string,w:number,h:number}} */
export function makeBarcode(id, preset, textOpts, canvas = document.createElement('canvas')) {
  JsBarcode(canvas, id, barcodeOptions(id, preset, textOpts));
  return { url: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height };
}

/**
 * สร้างรหัสทีละช่วงเวลาสั้น ๆ (~50ms) แล้วคืนเวลาให้หน้าจอ เพื่อไม่ให้ browser ค้าง
 * @param {{index:number,value:string,barcodeOk:boolean}[]} targets
 * @param {{preset, type:'both'|'qr'|'barcode', showText:boolean, mask:boolean}} settings
 * @param {(done:number,total:number)=>void} onProgress
 * @param {{cancelled:boolean}} signal
 * @returns {Promise<Map<number,{qr?:{url,w,h},barcode?:{url,w,h}}>>}
 */
export async function generateAll(targets, settings, onProgress, signal = { cancelled: false }) {
  const out = new Map();
  const qrCanvas = document.createElement('canvas');
  const bcCanvas = document.createElement('canvas');
  // คืนเวลาให้หน้าจอ: MessageChannel ไม่โดนหน่วงขั้นต่ำแบบ setTimeout
  const channel = new MessageChannel();
  const yieldToPage = () =>
    new Promise((resolve) => {
      channel.port1.onmessage = resolve;
      channel.port2.postMessage(null);
    });
  let i = 0;
  while (i < targets.length) {
    if (signal.cancelled) break;
    const sliceEnd = performance.now() + 50; // ~20 ครั้ง/วินาที: progress ยังลื่น แต่เสียเวลาสลับน้อย
    while (i < targets.length && performance.now() < sliceEnd) {
      const t = targets[i++];
      const codes = {};
      if (settings.type !== 'barcode') codes.qr = makeQr(t.value, settings.preset, qrCanvas);
      // ข้อมูลที่ Barcode ใส่ไม่ได้ (ภาษาไทย / ยาวเกิน) ได้เฉพาะ QR
      if (settings.type !== 'qr' && t.barcodeOk) codes.barcode = makeBarcode(t.value, settings.preset, settings, bcCanvas);
      out.set(t.index, codes);
    }
    onProgress(i, targets.length);
    await yieldToPage();
  }
  channel.port1.close();
  return out;
}
