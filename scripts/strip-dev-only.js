// ลบ element ที่มี data-dev-only (เช่น ปุ่ม "ลองใช้ข้อมูลตัวอย่าง") ออกจากหน้าเว็บตอน build
// ตอน npm run dev ยังเห็นปุ่มไว้ทดสอบ แต่เว็บที่ deploy จริงจะไม่มี
const DEV_ONLY_RE = /<(button|a|div|span|p)\b[^>]*\bdata-dev-only\b[^>]*>[\s\S]*?<\/\1>/g;

export function stripDevOnly(html) {
  return html.replace(DEV_ONLY_RE, '');
}

export function stripDevOnlyPlugin() {
  return {
    name: 'strip-dev-only',
    apply: 'build',
    transformIndexHtml: stripDevOnly,
  };
}
