// ใส่ Content-Security-Policy ลงหน้าเว็บตอน build
// connect-src 'none' = browser จะไม่ยอมให้หน้านี้ส่งข้อมูลออกไปที่ใดเลย (fetch/XHR/WebSocket/beacon)
// จึงรับประกันระดับ browser ว่าข้อมูลไม่ถูกส่งออกนอกเครื่อง
// ไม่กำหนด script-src/style-src เพราะ Apps Script ฉีดสคริปต์ของตัวเองเข้ามาในหน้า และโค้ดเราเป็น inline ทั้งหมด
export const CSP = [
  "connect-src 'none'",
  "form-action 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  'worker-src blob:', // ใช้ worker จากโค้ดที่ฝังในหน้าเพื่อสร้าง Excel ในเครื่อง
  "base-uri 'none'",
  'img-src data: blob:',
  'font-src data:',
].join('; ');

export function cspPlugin() {
  return {
    name: 'inject-csp',
    apply: 'build', // ตอน dev ไม่ใส่ เพราะ Vite ต้องใช้ WebSocket สำหรับ hot reload
    transformIndexHtml(html) {
      return html.replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
    },
  };
}
