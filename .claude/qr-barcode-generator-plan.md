# แผนงานโปรเจกต์ QR & Barcode Generator (เลขบัตรประชาชน)

## ความต้องการ

- สร้าง QR Code และ Barcode จากเลขบัตรประจำตัวประชาชน
- คัดลอกข้อมูลจาก Excel มาวาง แล้วสร้างได้หลายค่าในครั้งเดียว
- ส่งออกผลลัพธ์เป็นไฟล์ Excel

**Tech stack:** Google Apps Script, clasp, Node.js

---

## 1. ภาพรวมสถาปัตยกรรม

ทำเป็น **Apps Script Web App (HtmlService)** ส่วน QR, Barcode และไฟล์ Excel ให้สร้างฝั่ง browser ทั้งหมด

```
[ผู้ใช้วางข้อมูลจาก Excel] → [Validate เลข 13 หลัก] → [สร้าง QR + Barcode (JS ใน browser)]
        → [Preview ตาราง] → [Export .xlsx ที่ฝังรูป (ExcelJS)] → ดาวน์โหลด
```

เหตุผลที่เลือกแบบนี้:

- **PDPA:** เลขบัตรประชาชนเป็นข้อมูลส่วนบุคคล จึงไม่ควรส่งไปให้ API ภายนอก (เช่น `api.qrserver.com`, quickchart) สร้างรูป ถ้าสร้างใน browser ข้อมูลจะไม่ออกจากเครื่องผู้ใช้เลย
- **Apps Script ใช้เป็นที่ host และจำกัดสิทธิ์** เช่น ให้เข้าได้เฉพาะคนในโดเมน Google Workspace ขององค์กร และเก็บ log การใช้งานได้ (ถ้าต้องการ)
- **ฝังรูปใน Excel ได้จริง:** ใช้ ExcelJS ฝังภาพ PNG ลงในไฟล์ ถ้าใช้ `=IMAGE()` ใน Google Sheets แล้ว export ออกมา รูปมักหาย
- **Node.js + clasp** ใช้ build/bundle โค้ดฝั่งหน้าเว็บให้เป็นไฟล์ HTML ไฟล์เดียว แล้ว `clasp push` ขึ้นไป

## 2. Tech Stack รายละเอียด

| ส่วน | เครื่องมือ |
|---|---|
| Host / Auth | Google Apps Script Web App (`doGet` + HtmlService) |
| Dev workflow | Node.js, clasp, Vite + `vite-plugin-singlefile` (รวม JS/CSS เป็น HTML ไฟล์เดียว) |
| QR Code | `qrcode` (npm) → `toDataURL()` |
| Barcode | `JsBarcode` แบบ **Code 128** (ไม่ใช้ EAN-13 เพราะ checksum ไม่ตรงกับเลขบัตรฯ) |
| Export Excel | `ExcelJS` (ฝังรูปได้) + `file-saver` |
| ภาษา | JavaScript (เลือกแล้ว) |

## 3. โครงสร้างโปรเจกต์

```
qr-barcode-generator/
├── .clasp.json            # rootDir: "dist"
├── package.json
├── vite.config.ts
├── src/
│   ├── server/
│   │   └── Code.ts        # doGet(), (option) log การใช้งาน
│   └── client/
│       ├── index.html
│       ├── main.ts        # UI logic
│       ├── parser.ts      # แยกค่าจากข้อความที่วาง
│       ├── validator.ts   # ตรวจ checksum เลขบัตร
│       ├── generator.ts   # สร้าง QR / Barcode
│       └── exporter.ts    # สร้าง .xlsx
├── dist/                  # ผลลัพธ์ build → clasp push
│   ├── appsscript.json
│   ├── Code.js
│   └── index.html
└── tests/                 # unit test parser/validator
```

## 4. ฟีเจอร์และ Logic สำคัญ

### 4.1 การวางข้อมูลจาก Excel

- รับข้อความจาก `<textarea>` แล้วแยกบรรทัดด้วย `\n` และแยกคอลัมน์ด้วย `\t` (เวลา copy จาก Excel จะได้เป็น tab-separated)
- ให้เลือกได้ว่าคอลัมน์ไหนคือเลขบัตร เผื่อมีคอลัมน์ชื่อ-สกุลติดมาด้วย และใส่คอลัมน์อื่นลงไฟล์ export ได้
- ตัดช่องว่างและขีดออก เช่น `1-2345-67890-12-3` → `1234567890123`
- ระวังกรณีค่าใน Excel กลายเป็น `1.23457E+12` (Excel เก็บเป็นตัวเลข) ให้ตรวจจับแล้วแจ้งผู้ใช้ให้ตั้งคอลัมน์เป็น Text ก่อน copy

### 4.2 ตรวจสอบเลขบัตร (checksum หลักที่ 13)

```js
function isValidThaiId(id) {
  if (!/^\d{13}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(id[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(id[12]);
}
```

แสดงสถานะในตาราง preview:

- ✅ ถูกต้อง
- ❌ รูปแบบผิด (ไม่ใช่ตัวเลข 13 หลัก)
- ⚠️ checksum ไม่ผ่าน
- 🔁 ซ้ำ

ให้ผู้ใช้เลือกได้ว่าจะข้ามรายการที่ผิดหรือไม่

### 4.3 สร้างรหัส

- QR: error correction ระดับ M ขนาดประมาณ 150px
- Barcode: Code 128 จะแสดงตัวเลขใต้แท่งหรือไม่ก็ตั้งค่าได้
- ตั้งค่าได้: ขนาด, จะสร้าง QR อย่างเดียว / Barcode อย่างเดียว / ทั้งสองแบบ, จะ mask เลขบนภาพหรือไม่

### 4.4 Export Excel

- คอลัมน์ในไฟล์: ลำดับ | เลขบัตร (เก็บเป็น Text) | คอลัมน์เพิ่มเติม | QR (รูป) | Barcode (รูป) (ตัดคอลัมน์สถานะออกตามที่ผู้ใช้ขอ)
- ปรับความสูงแถวและความกว้างคอลัมน์ให้พอดีกับรูป
- ตั้งชื่อไฟล์ เช่น `qr-barcode_YYYY-MM-DD_HHmm.xlsx`
- ถ้าข้อมูลเยอะ (เช่นเกิน 500 แถว) ให้แสดง progress bar และสร้างทีละชุด (chunk) เพื่อไม่ให้ browser ค้าง

## 5. แผนงานแบ่งเฟส

### เฟส 0: Setup
- [x] สร้าง Apps Script project
- [x] `clasp login` / `clasp create`
- [x] ตั้ง Vite + `vite-plugin-singlefile`
- [x] ทดลอง push หน้า Hello World และ deploy เป็น Web App ได้
- [ ] ทดสอบการดาวน์โหลดไฟล์จาก Web App บน Chrome / Edge / Safari (ผู้ใช้ยืนยันว่าดาวน์โหลดได้แล้ว รอยืนยัน Safari ใน UAT)

### เฟส 1: Input & Validate
- [x] หน้า textarea สำหรับวางข้อมูล
- [x] Parser แยก tab / บรรทัด และเลือกคอลัมน์เลขบัตร
- [x] Validator (รูปแบบ, checksum, ค่าซ้ำ) พร้อม unit test
- [x] ตาราง preview พร้อมสถานะ

### เฟส 2: Generate
- [x] สร้าง QR / Barcode ด้วย canvas
- [x] แสดง preview ในตาราง
- [x] ตั้งค่าขนาด / ชนิดรหัส

### เฟส 3: Export
- [x] ExcelJS ฝังรูป QR และ Barcode
- [x] จัด layout แถว/คอลัมน์
- [ ] ทดสอบเปิดไฟล์ใน Excel / Google Sheets / LibreOffice (Excel ผ่านแล้ว: เลขเป็น Text, รูปครบ — Google Sheets/LibreOffice รอ UAT)
- [ ] ทดสอบสแกนด้วยมือถือและเครื่องอ่าน barcode จริง

### เฟส 4: Performance & UX
- [x] Chunk processing + progress bar
- [x] ปุ่มล้างข้อมูล / นำเข้าใหม่
- [x] ข้อความ error ภาษาไทย

### เฟส 5: Security & Deploy
- [x] ตั้งสิทธิ์ Web App (ใช้ Execute as: USER_DEPLOYING, Access: ANYONE ต้อง login เพราะ deploy จาก Gmail ส่วนตัว — ดู README)
- [x] ยืนยันว่าไม่มีการเก็บเลขบัตรฝั่ง server
- [ ] Deploy เวอร์ชัน production

### เฟส 6: UAT & คู่มือ
- [ ] ให้ผู้ใช้จริงทดสอบ (เช็กลิสต์ใน docs/UAT.md)
- [x] เขียนคู่มือการใช้งานสั้น ๆ
- [ ] เก็บ feedback และปรับปรุง

## 6. ความเสี่ยงและข้อควรระวัง

- **PDPA:** ไม่ log เลขบัตรลง Sheet / Logger และไม่ใช้ API ภายนอก ถ้าจะเก็บ log ให้เก็บเฉพาะจำนวนรายการ เวลา และผู้ใช้
- **Barcode ไม่ใช่ข้อมูลลับ:** ใครสแกนก็อ่านเลขได้ทันที ต้องควบคุมการแจกจ่ายไฟล์ export ด้วย
- **ขนาด bundle:** ExcelJS ค่อนข้างใหญ่ (ประมาณ 1MB) แต่ยังอยู่ในขีดจำกัดของ HtmlService ได้ อีกทางคือโหลดจาก CDN แต่จะต้องพึ่งเน็ตภายนอก
- **ไฟล์ใหญ่:** ไฟล์ที่มีหลายพันรูปจะมีขนาดใหญ่ ควรกำหนดเพดาน เช่น 2,000 รายการต่อครั้ง
- **iframe sandbox ของ Apps Script:** การดาวน์โหลดไฟล์จาก Web App อาจมีปัญหาในบาง browser ควรทดสอบตั้งแต่เฟส 0

## 7. Definition of Done

- [x] วางข้อมูลจาก Excel ได้หลายร้อยแถวในครั้งเดียว (ทดสอบ 2,000 แถว)
- [x] แจ้งเลขที่ผิดรูปแบบ, checksum ไม่ผ่าน หรือซ้ำได้ถูกต้อง
- [ ] QR และ Barcode สแกนออกมาได้ตรงกับเลขบัตรทุกตัว (สุ่มตรวจด้วยเครื่องจริง)
- [x] ไฟล์ .xlsx เปิดใน Excel แล้วเห็นรูปครบ และเลขบัตรไม่กลายเป็น E+12
- [x] เลขบัตรไม่ถูกส่งออกไปนอก browser ของผู้ใช้
