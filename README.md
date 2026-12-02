# QR & Barcode Generator (เลขบัตรประชาชน)

Web App บน Google Apps Script สำหรับสร้าง QR Code และ Barcode (Code 128) จากเลขบัตรประจำตัวประชาชนที่คัดลอกมาจาก Excel ตรวจความถูกต้องของเลข แล้วส่งออกเป็นไฟล์ `.xlsx` ที่ฝังรูปไว้

**ข้อมูลไม่ออกจากเครื่องผู้ใช้:** การตรวจเลข การสร้างรูป และการสร้างไฟล์ Excel ทำใน browser ทั้งหมด ฝั่ง server (Apps Script) มีหน้าที่แค่ส่งหน้าเว็บให้

- คู่มือสำหรับผู้ใช้งาน: [docs/คู่มือการใช้งาน.md](docs/คู่มือการใช้งาน.md)
- แผนงาน: [.claude/qr-barcode-generator-plan.md](.claude/qr-barcode-generator-plan.md)

## เริ่มต้นพัฒนา

ต้องมี Node.js 20 ขึ้นไป และบัญชี Google ที่ `clasp login` แล้ว

```bash
npm install
npm run dev        # เปิดหน้าเว็บที่ http://localhost:5173 (แก้โค้ดแล้วหน้าเว็บอัปเดตเอง)
npm test           # รัน unit test ทั้งหมด
npm run build      # สร้าง dist/ (index.html ไฟล์เดียว + Code.js + appsscript.json)
```

> ชื่อโฟลเดอร์มีเครื่องหมาย `&` ซึ่งทำให้ npm บน Windows เรียกคำสั่ง `vite`/`vitest` ตรง ๆ ไม่ได้ สคริปต์ใน `package.json` จึงเรียกผ่าน `node node_modules/...` ถ้าเพิ่มสคริปต์ใหม่ให้ใช้รูปแบบเดียวกัน

## Deploy ขึ้น Apps Script

```bash
npm run deploy -- "ข้อความอธิบายเวอร์ชัน"   # build + push + อัปเดต deployment เดิม (URL ไม่เปลี่ยน) ← ใช้ตัวนี้เป็นหลัก
npm run push                              # build + push อย่างเดียว (URL /exec ยังเป็นเวอร์ชันเดิม)
npm run deploy:init                       # ครั้งแรกครั้งเดียว: สร้าง deployment แล้วเก็บ deploymentId ใน .clasp.json
```

ถ้า deploy แล้วหน้าเว็บยังเป็นแบบเดิม ให้กด Ctrl+F5 (browser อาจจำหน้าเก่าไว้)

ชื่อบนแท็บ browser แก้ที่ `<title>` ใน `src/client/index.html` ที่เดียว ตอน build จะคัดลอกไปใส่ `.setTitle()` ใน `dist/Code.js` ให้เอง (Apps Script ใช้ชื่อจาก server ไม่ใช่จาก `<title>`)

URL ของ Web App: `https://script.google.com/macros/s/<deploymentId>/exec`

### สิทธิ์การเข้าใช้ (`src/server/appsscript.json`)

| ค่า | ตั้งไว้ | ความหมาย |
|---|---|---|
| `access` | `ANYONE` | ทุกคนที่ login บัญชี Google เข้าได้ (ต้อง login ก่อนเสมอ) |
| `executeAs` | `USER_DEPLOYING` | รันในชื่อผู้ deploy ผู้ใช้จึงไม่ต้องกดอนุญาตสิทธิ์ใด ๆ (แอปไม่ขอสิทธิ์อะไรเลย) |

ถ้า deploy จากบัญชี Google Workspace ขององค์กร และต้องการให้เข้าได้เฉพาะคนในองค์กร ให้เปลี่ยน `access` เป็น `DOMAIN` แล้ว push และ deploy ใหม่

## ความปลอดภัยและ PDPA

- **Server ไม่รับข้อมูล:** `Code.js` มีแค่ `doGet()` ที่ส่งหน้าเว็บ ไม่มี `doPost` ไม่ใช้ `google.script.run` ไม่เขียน log ไม่บันทึกลง Sheet/Drive/Properties
- **Browser ถูกล็อกไม่ให้ส่งข้อมูลออก:** ตอน build จะใส่ Content-Security-Policy `connect-src 'none'` (ดู `scripts/csp-plugin.js`) browser จะบล็อก fetch/XHR/WebSocket/beacon ทุกชนิดจากหน้านี้
- **ไม่โหลดอะไรจากภายนอก:** JavaScript, CSS และฟอนต์ถูกรวมไว้ใน `index.html` ไฟล์เดียว ไม่มี CDN
- **มีเทสต์คุมไว้:** `tests/privacy.test.js` จะล้มทันทีถ้ามีใครเพิ่มโค้ดที่ส่งข้อมูลออกหรือให้ server เก็บ/log ข้อมูล
- **ข้อควรระวัง:** Barcode และ QR ไม่ใช่การเข้ารหัสลับ ใครสแกนก็อ่านเลขบัตรได้ ต้องควบคุมการแจกจ่ายไฟล์ Excel ที่ส่งออกเอง ตัวเลือก "ซ่อนเลขบางส่วน" ซ่อนแค่ตัวเลขที่พิมพ์ใต้ Barcode เท่านั้น

### ตรวจหลัง deploy

1. เปิด URL ของ Web App แล้วกด F12 > Console ต้องไม่มี error สีแดงจากแอป (ถ้ามีข้อความ CSP ที่มาจากสคริปต์ของ Google เองถือว่าปกติ ไม่กระทบการทำงาน)
2. แท็บ Network: วางข้อมูล สร้างรหัส และดาวน์โหลด ต้องไม่มี request ใหม่ออกไปนอกเครื่อง
3. ทดสอบดาวน์โหลดบน Chrome, Edge และ Safari (ถ้ามี)

## โครงสร้างโค้ด

```
src/server/Code.js          doGet() ส่งหน้าเว็บ
src/server/appsscript.json  manifest + สิทธิ์ Web App
src/client/
  index.html, styles.css, fonts.css   หน้าเว็บ
  main.js        เชื่อมหน้าจอกับ logic ทั้งหมด
  parser.js      แยกข้อความที่วางจาก Excel เป็นตาราง, เดาคอลัมน์เลขบัตรและหัวตาราง
  validator.js   ตรวจเลข 13 หลัก, checksum, ซ้ำ, E+12
  messages.js    ข้อความสถานะภาษาไทย
  codes.js       ขนาดสำเร็จรูป, การซ่อนเลข, ตัวเลือก Barcode
  generator.js   สร้างภาพ QR/Barcode (แบ่งเป็นช่วงไม่ให้ browser ค้าง)
  exporter.js    สร้างไฟล์ .xlsx ด้วย ExcelJS
  report.js      รายการที่ต้องแก้ไข (คัดลอกไปวางใน Excel)
scripts/
  clasp.js       คำสั่ง push / deploy:init / deploy
  copy-server.js คัดลอกไฟล์ server ไป dist/
  csp-plugin.js  ใส่ Content-Security-Policy ตอน build
tests/           unit test (vitest)
```
