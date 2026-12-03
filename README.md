# QR & Barcode Generator

Web App บน Google Apps Script สำหรับสร้าง QR Code และ Barcode (Code 128) จากข้อมูลที่คัดลอกมาจาก Excel เช่น รหัสสินค้า เลขพัสดุ ลิงก์ และข้อความ ตรวจค่าว่าง ค่าซ้ำ และตัวเลขที่ Excel แปลงเป็น E+ แล้วส่งออกเป็นไฟล์ `.xlsx` สำหรับทำงานต่อ หรือ `.pdf` สำหรับเปิดดูและส่งต่อ

ข้อมูลที่มีภาษาไทยหรือยาวเกิน 80 ตัวอักษรได้เฉพาะ QR เพราะ Code 128 ใส่ได้แค่ ASCII

**QR แผนที่:** ถ้าข้อมูลมีพิกัด แอปตรวจเจอเองและทำ QR ที่สแกนแล้วเปิดจุดนั้นใน Google Maps ได้ (`https://www.google.com/maps/search/?api=1&query=lat,long`)
- พิกัดอยู่ได้ทั้งในเซลล์เดียว หรือแยกคอลัมน์ Lat / Long โดยมีหรือไม่มีหัวตารางก็ได้
- รองรับองศาทศนิยม องศา–ลิปดา(–พิลิปดา) N/S/E/W เลขไทย `geo:` WKT `POINT` GeoJSON และลิงก์ Google Maps ที่มีพิกัดใน URL
- แถวลิงก์แผนที่ได้เฉพาะ QR เลือกได้ทั้งชุด (**QR แผนที่** / **ไม่ทำเป็นลิงก์**) หรือกดหมุดทีละแถว
- การอ่านพิกัดทำในเครื่องทั้งหมด ไม่เรียก Google Maps ลิงก์ย่อ (เช่น `maps.app.goo.gl`) และ UTM จึงอ่านไม่ได้ ต้องแปลงเป็นละติจูด/ลองจิจูดก่อน

**สร้างไฟล์ในเบราว์เซอร์:** Apps Script มีหน้าที่ส่งหน้าเว็บ การแชร์ไฟล์จะเริ่มเมื่อผู้ใช้กดแชร์และเลือกปลายทาง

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

ไอคอนบนแท็บ (favicon) คือ `assets/favicon.png` ที่ `Code.js` ชี้ไปที่ลิงก์ raw ของ GitHub (Apps Script รับเฉพาะลิงก์รูปจากอินเทอร์เน็ต) ถ้าจะเปลี่ยนรูป แก้ `assets/favicon.svg` แล้วรัน `node scripts/make-favicon.mjs "<path ของ chrome.exe>"` จากนั้น push ขึ้น GitHub ก่อน deploy

URL ของ Web App: `https://script.google.com/macros/s/<deploymentId>/exec`

### สิทธิ์การเข้าใช้ (`src/server/appsscript.json`)

| ค่า | ตั้งไว้ | ความหมาย |
|---|---|---|
| `access` | `ANYONE_ANONYMOUS` | ใครมีลิงก์ก็เข้าได้ ไม่ต้อง login บัญชี Google |
| `executeAs` | `USER_DEPLOYING` | รันในชื่อผู้ deploy ผู้ใช้จึงไม่ต้องกดอนุญาตสิทธิ์ใด ๆ (แอปไม่ขอสิทธิ์อะไรเลย) |

สิทธิ์การเข้าใช้ต้องแก้ที่ไฟล์นี้เท่านั้น ถ้าไปเปลี่ยนในหน้า Apps Script บนเว็บ ครั้งถัดไปที่ `npm run push` / `npm run deploy` ค่าจากไฟล์นี้จะทับกลับ

ค่าอื่นที่ใช้ได้: `ANYONE` (ต้อง login บัญชี Google ก่อน), `DOMAIN` (เฉพาะคนในองค์กร Google Workspace ของผู้ deploy) แก้แล้ว push และ deploy ใหม่

## ความปลอดภัยและ PDPA

- **Server ไม่รับข้อมูล:** `Code.js` มีแค่ `doGet()` ที่ส่งหน้าเว็บ ไม่มี `doPost` ไม่ใช้ `google.script.run` ไม่เขียน log ไม่บันทึกลง Sheet/Drive/Properties
- **Browser ถูกล็อกไม่ให้ส่งข้อมูลออก:** ตอน build จะใส่ Content-Security-Policy `connect-src 'none'` (ดู `scripts/csp-plugin.js`) browser จะบล็อก fetch/XHR/WebSocket/beacon ทุกชนิดจากหน้านี้
- **ไม่โหลดอะไรจากภายนอก:** JavaScript, CSS และฟอนต์ถูกรวมไว้ใน `index.html` ไฟล์เดียว ไม่มี CDN
- **มีเทสต์คุมไว้:** `tests/privacy.test.js` จะล้มทันทีถ้ามีใครเพิ่มโค้ดที่ส่งข้อมูลออกหรือให้ server เก็บ/log ข้อมูล
- **ข้อควรระวัง:** Barcode และ QR ไม่ใช่การเข้ารหัสลับ ใครสแกนก็อ่านข้อมูลได้ ถ้าเป็นข้อมูลส่วนบุคคลต้องควบคุมการแจกจ่ายไฟล์ Excel ที่ส่งออกเอง ตัวเลือก "ซ่อนบางส่วน" ซ่อนแค่ข้อความที่พิมพ์ใต้ Barcode เท่านั้น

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
  parser.js      แยกข้อความที่วางจาก Excel เป็นตาราง, เดาคอลัมน์และหัวตาราง, เลขแถวข้างกล่อง
  validator.js   ตรวจค่าว่าง, ซ้ำ, E+ จาก Excel, ยาวเกิน QR, Barcode ใส่ได้ไหม
  maps.js        อ่านพิกัดหลายรูปแบบ, เดาคอลัมน์ Lat/Long, สร้างลิงก์ Google Maps สำหรับ QR แผนที่
  input-data.js  รวมขั้นตอนอ่านข้อมูลที่วาง (ตาราง, หัวตาราง, พิกัด, ตรวจค่า)
  input-worker.js  รัน input-data.js เบื้องหลังเมื่อวางข้อมูลเยอะ ไม่ให้หน้าเว็บค้าง
  messages.js    ข้อความสถานะภาษาไทย
  codes.js       ขนาดสำเร็จรูป, การซ่อนบางส่วน (เหลือ 4 ตัวท้าย), ตัวเลือก Barcode
  generator.js   สร้างภาพ QR/Barcode (แบ่งเป็นช่วงไม่ให้ browser ค้าง)
  exporter.js    สร้างไฟล์ .xlsx ด้วย ExcelJS, แยกหลายไฟล์และรวมเป็น .zip (JSZip)
  filenames.js   ชื่อไฟล์ที่ดาวน์โหลด: ค่าเริ่มต้นวันเวลา, ตั้งเอง, เลขลำดับเมื่อแยกไฟล์, กันชื่อซ้ำ
  pdf-export.js  สร้างไฟล์ .pdf (pdf-lib + ฟอนต์ Anuphan ในเครื่อง)
  export-worker.js  สร้างไฟล์ Excel / .zip เบื้องหลัง (ยกเลิกได้)
  download.js    บันทึกไฟล์ รวมกรณี iPhone/iPad และเปิดจากแอป LINE
  report.js      รายการที่ต้องแก้ไข (คัดลอกไปวางใน Excel)
  importer.js    นำเข้าไฟล์ .xlsx / .csv / .txt (อ่านในเครื่อง, CSV ไทย Windows-874, ตัวเลขยาวไม่เป็น E+)
scripts/
  clasp.js       คำสั่ง push / deploy:init / deploy
  copy-server.js คัดลอกไฟล์ server ไป dist/
  csp-plugin.js  ใส่ Content-Security-Policy ตอน build
tests/           unit test (vitest)
```
