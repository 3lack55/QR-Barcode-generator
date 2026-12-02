/**
 * Entry point ของ Web App
 * หมายเหตุ PDPA: ฝั่ง server แค่ส่งหน้าเว็บให้เท่านั้น ไม่รับและไม่เก็บเลขบัตรใด ๆ
 * QR, Barcode และไฟล์ Excel ถูกสร้างใน browser ของผู้ใช้ทั้งหมด
 */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('สร้าง QR & Barcode จากเลขบัตรประชาชน')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}
