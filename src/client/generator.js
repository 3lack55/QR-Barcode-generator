// สร้างภาพ QR และ Barcode ใน browser โดยใช้ PNG สำหรับไฟล์ Excel
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { barcodeOptions } from './codes.js';

const QR_MARGIN = 4; // ขอบเงียบ 4 โมดูลตามมาตรฐาน QR
const SVG_NS = 'http://www.w3.org/2000/svg';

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

/** สร้าง Barcode Code 128 สำหรับแสดงในหน้าเว็บและฝังใน Excel */
export function makeBarcode(id, preset, textOpts, canvas = document.createElement('canvas')) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  JsBarcode([canvas, svg], id, barcodeOptions(id, preset, textOpts));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');

  // เก็บแท่งทั้งหมดเป็น path เดียวเพื่อให้ตารางข้อมูลจำนวนมากมี DOM ขนาดเล็ก
  const bars = svg.querySelector('g');
  const path = document.createElementNS(SVG_NS, 'path');
  const segments = [];
  for (const bar of bars.querySelectorAll('rect')) {
    const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name) => Number(bar.getAttribute(name)));
    segments.push(`M${x} ${y}h${width}v${height}h-${width}z`);
    bar.remove();
  }
  path.setAttribute('d', segments.join(''));
  bars.prepend(path);
  return { url: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height, svg: svg.outerHTML };
}

/** แบ่งแถวเป็นช่วง [เริ่ม, จบ) ตามขนาดชุด */
export function chunkRanges(total, size) {
  if (!Number.isInteger(size) || size < 1) throw new RangeError('Chunk size must be a positive integer');
  const ranges = [];
  for (let start = 0; start < total; start += size) {
    ranges.push([start, Math.min(start + size, total)]);
  }
  return ranges;
}

/**
 * สร้างรหัสเป็นชุด ชุดละ 1,000 แถวโดยปริยาย และคืนเวลาให้หน้าจอทุก ~50ms
 * @param {{index:number,value:string,barcodeOk:boolean,type?:'qr'}[]} targets
 * @param {{preset, type:'both'|'qr'|'barcode', showText:boolean, mask:boolean}} settings
 * @param {(done:number,total:number,chunk:number,chunks:number)=>void} onProgress
 * @param {{cancelled:boolean}} signal
 * @param {{chunkSize?:number,out?:Map}} [options] out อาจมีภาพที่สร้างไว้แล้วสำหรับแต่ละแถว
 * @returns {Promise<Map<number,{qr?:{url,w,h},barcode?:{url,w,h,svg}}>>}
 */
export async function generateAll(targets, settings, onProgress, signal = { cancelled: false }, { chunkSize = 1000, out = new Map() } = {}) {
  const chunks = chunkRanges(targets.length, chunkSize);
  const qrCanvas = document.createElement('canvas');
  const bcCanvas = document.createElement('canvas');
  // คืนเวลาให้หน้าจอ: MessageChannel ไม่โดนหน่วงขั้นต่ำแบบ setTimeout
  const channel = new MessageChannel();
  const yieldToPage = () =>
    new Promise((resolve) => {
      channel.port1.onmessage = resolve;
      channel.port2.postMessage(null);
    });
  try {
    for (const [chunk, range] of chunks.entries()) {
      if (signal.cancelled) break;
      let [i, end] = range;
      while (i < end && !signal.cancelled) {
        const sliceEnd = performance.now() + 50;
        while (i < end && performance.now() < sliceEnd) {
          const t = targets[i++];
          const codes = out.get(t.index) ?? {};
          const type = t.type ?? settings.type;
          if (type !== 'barcode' && !codes.qr) codes.qr = makeQr(t.value, settings.preset, qrCanvas);
          // ข้อมูลที่ Barcode ใส่ไม่ได้ (ภาษาไทย / ยาวเกิน) ได้เฉพาะ QR
          if (type !== 'qr' && t.barcodeOk && !codes.barcode) {
            codes.barcode = makeBarcode(t.value, settings.preset, settings, bcCanvas);
          }
          out.set(t.index, codes);
        }
        onProgress(i, targets.length, chunk + 1, chunks.length);
        await yieldToPage();
      }
      // คืนเวลาให้เบราว์เซอร์วาดหน้าจอระหว่างชุด
      if (!signal.cancelled && chunk + 1 < chunks.length) await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    channel.port1.close();
    channel.port2.close();
  }
  return out;
}
