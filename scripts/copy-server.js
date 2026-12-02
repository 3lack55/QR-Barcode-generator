// คัดลอกไฟล์ฝั่ง server (Code.js, appsscript.json) ไปไว้ใน dist/ เพื่อให้ clasp push ขึ้นไปพร้อม index.html
// Code.js: ใส่ชื่อแท็บ (.setTitle) ให้ตรงกับ <title> ใน src/client/index.html อัตโนมัติ
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pageTitle, syncTitle } from './sync-title.js';

mkdirSync('dist', { recursive: true });

const title = pageTitle(readFileSync('src/client/index.html', 'utf8'));
writeFileSync('dist/Code.js', syncTitle(readFileSync('src/server/Code.js', 'utf8'), title));
console.log(`wrote dist/Code.js (title: ${title})`);

copyFileSync('src/server/appsscript.json', 'dist/appsscript.json');
console.log('copied src/server/appsscript.json -> dist/appsscript.json');
