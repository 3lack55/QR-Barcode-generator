// คัดลอกไฟล์ฝั่ง server (Code.js, appsscript.json) ไปไว้ใน dist/ เพื่อให้ clasp push ขึ้นไปพร้อม index.html
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('dist', { recursive: true });
for (const f of ['Code.js', 'appsscript.json']) {
  copyFileSync(`src/server/${f}`, `dist/${f}`);
  console.log(`copied src/server/${f} -> dist/${f}`);
}
