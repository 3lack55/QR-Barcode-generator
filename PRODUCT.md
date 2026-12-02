# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Plain JavaScript + Vite (`vite-plugin-singlefile`) bundled into one HTML file, served by a Google Apps Script Web App (HtmlService, sandboxed iframe). Deployed with clasp. Libraries: `qrcode`, `JsBarcode` (Code 128), `ExcelJS`, `file-saver`. Plan: `.claude/qr-barcode-generator-plan.md`.

## Users

Office staff who need QR codes and barcodes for lists of Thai national ID numbers. Mixed group: some use it occasionally and must understand it at first sight without reading a manual; others use it often and want speed (paste, check, download in as few steps as possible). Thai-speaking; all UI copy is Thai.

## Product Purpose

Turn a column of Thai national ID numbers copied from Excel into QR codes and Code 128 barcodes, catch bad numbers before they become bad codes, and hand back an .xlsx with the images embedded. Success: every exported code scans back to exactly the ID it should, and no wrong or duplicate ID slips through unnoticed.

## Positioning

Everything happens in the user's browser. ID numbers never leave the machine: no external QR APIs, no server storage. That is the reason to use this instead of a free online generator.

## Operating Context

- Desktop/laptop computer is the primary device (data is copied from Excel). Mobile is not a target, but the page must not break on a narrow window.
- Input arrives as tab-separated text pasted from Excel or Google Sheets, often with extra columns (name, surname, etc.) and sometimes a header row.
- Exported files are used three ways: printed on paper/sticker labels and scanned, scanned directly from the screen, and inserted into other documents/systems (e.g. mail merge).
- Batch sizes from a handful to around 2,000 rows per run.
- Runs inside Apps Script's iframe; the user must be signed in to a Google account.

## Capabilities and Constraints

- Validates each ID: 13 digits, checksum (13th digit), duplicates, empty cells, and Excel scientific notation (`1.23457E+12`, which means the source column must be set to Text and re-copied).
- User picks which pasted column is the ID; other columns can be carried into the export.
- User chooses whether to skip invalid rows.
- Generate QR only, barcode only, or both; size settings; optional number under the barcode; optional masking of the number on the image.
- Export columns: order | ID (stored as text) | extra columns | QR image | barcode image | status. Filename `qr-barcode_YYYY-MM-DD_HHmm.xlsx`.
- Large batches need chunked processing with progress so the browser does not freeze. Proposed cap: 2,000 rows per run.
- PDPA: never log or transmit ID numbers.

## Brand Commitments

None. No organization name, logo, or colors. The app name is descriptive.

## Evidence on Hand

No real ID data is to be used in development. Use generated IDs with valid checksums (e.g. `1101700230708`, `1234567890121`, `3100500123458`).

## Product Principles

1. Privacy you can see: say plainly that data stays on this computer, and keep that promise in the code.
2. Catch problems before export: every row's status is visible and explained in plain Thai, with a fix.
3. Paste and go: sensible defaults (auto-detected ID column and header row) so the common case needs no settings.
4. Codes must scan: print and screen use win over decoration in every image decision.

## Accessibility & Inclusion

Thai-language UI at a comfortable reading size; status must never rely on color alone (icon plus text); full keyboard operation; WCAG AA contrast.
