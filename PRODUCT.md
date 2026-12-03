# Product

## Platform

web (all devices: desktop, tablet, phone)

## Stack

Plain JavaScript + Vite (`vite-plugin-singlefile`) bundled into one HTML file, served by a Google Apps Script Web App (HtmlService, sandboxed iframe). Deployed with clasp. Libraries: `qrcode`, `JsBarcode` (Code 128), `ExcelJS`, `file-saver`. Plan: `.claude/qr-barcode-generator-plan.md`.

## Users

Thai-speaking staff who need QR codes and barcodes for lists of values: product codes, parcel numbers, member numbers, links, free text. Mixed group: some use it occasionally and must understand it at first sight without a manual; others use it often and want speed (paste, check, download in few steps). All UI copy is Thai. Used on computers, tablets and phones.

## Product Purpose

Turn a column of values copied from Excel (or typed/pasted on a phone) into QR codes and Code 128 barcodes, flag values that would make bad or wasted codes, and hand back an .xlsx with the images embedded. Success: every exported code scans back to exactly the value it should.

## Positioning

Everything happens in the user's browser. Data never leaves the device: no external QR APIs, no server storage, outgoing connections blocked by CSP. That is the reason to use this instead of a free online generator.

## Operating Context

- Works on desktop, tablet and phone. Desktop: paste from Excel. Phone/tablet: paste from Excel/Sheets apps or type.
- Input arrives as tab-separated text, often with extra columns and sometimes a header row.
- Exported files are printed on paper/sticker labels and scanned, scanned from screen, or inserted into other documents/systems.
- Supports batches above 2,000 rows. Practical batch size depends on the device and generated images.
- Runs inside Apps Script's iframe; anyone with the link can open it, no Google sign-in required (`access: ANYONE_ANONYMOUS`).

## Capabilities and Constraints

- Accepts any value (no format is enforced). Values are trimmed at both ends; inner text is used as-is.
- Flags: empty cells, duplicates (skippable), Excel scientific notation (`1.23457E+12`, value already lost), values too long for a QR (> 2,331 UTF-8 bytes).
- Code 128 only encodes printable ASCII: values with Thai text or longer than 80 characters get a QR only, with the reason shown.
- User picks which pasted column to encode (default: first column with data); other columns can be carried into the export.
- QR only, barcode only, or both; three sizes; optional text under the barcode; optional masking that keeps the last 4 characters (text under the barcode only, never the encoded data).
- Export columns: order | value (stored as text) | extra columns | QR image | barcode image. No status column. File name is editable (default `qr-barcode_YYYY-MM-DD_HHmm`; characters invalid in file names become spaces). Optionally split into 2–100 files (rows divided evenly in order) and downloaded together as one `.zip` named after the main name; parts default to the main name plus a number (`name_01.xlsx`), or each part can be named individually (blank = numbered default, duplicates get ` (2)`).
- Generation runs in batches of 1,000 with progress and cancellation. Eligible rows are exported into one workbook. The results display up to 500 rows per desktop page and 15 cards per mobile page.
- Privacy: never log or transmit the data.

## Brand Commitments

None. No organization name, logo, or colors. The app name is descriptive.

## Product Principles

1. Privacy you can see: say plainly that data stays on this device, and keep that promise in the code.
2. Catch problems before export: every row's status is visible and explained in plain Thai, with a fix.
3. Paste and go: sensible defaults (first column, guessed header row) so the common case needs no settings.
4. Codes must scan: print and screen use win over decoration in every image decision.
5. Works on any device: phone layout is a first-class layout, not a squeezed desktop.

## Accessibility & Inclusion

Thai-language UI at a comfortable reading size; status never relies on color alone (icon plus text); full keyboard operation; touch targets at least 44px; inputs at 16px on phones; WCAG AA contrast.
