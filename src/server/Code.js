/**
 * Entry point ของ Web App
 * หมายเหตุ PDPA: ฝั่ง server แค่ส่งหน้าเว็บให้เท่านั้น ไม่รับและไม่เก็บข้อมูลใด ๆ
 * QR, Barcode และไฟล์ Excel ถูกสร้างใน browser ของผู้ใช้ทั้งหมด
 */
// ไอคอนบนแท็บ: Apps Script รับเฉพาะลิงก์รูปที่เปิดได้จากอินเทอร์เน็ต (ใส่ในหน้าเว็บเองไม่ได้)
// ไฟล์ต้นทางอยู่ที่ assets/favicon.png ใน repo (ต้อง push และ repo ต้องเป็น public)
const FAVICON_URL = 'https://raw.githubusercontent.com/3lack55/QR-Barcode-generator/main/assets/favicon.png';

function doGet() {
  const page = HtmlService.createHtmlOutputFromFile('index')
    .setTitle('QR & Barcode Generator') // ตอน build จะถูกแทนด้วย <title> ใน src/client/index.html
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setFaviconUrl(FAVICON_URL)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  // The public deployment URL is used to reopen the app outside LINE's internal browser.
  const url = ScriptApp.getService().getUrl();
  if (url) {
    const escaped = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    page.setContent(page.getContent().replace('<html lang="th">', `<html lang="th" data-app-url="${escaped}">`));
  }
  return page;
}
