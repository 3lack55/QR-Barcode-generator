import { describe, expect, it } from 'vitest';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { PNG } from 'pngjs';
import { buildExportPdf } from '../src/client/pdf-export.js';

function image(width, height) {
  const png = new PNG({ width, height });
  png.data.fill(255);
  return { url: `data:image/png;base64,${PNG.sync.write(png).toString('base64')}` };
}

const codes = {
  qr: image(150, 150),
  barcode: {
    ...image(280, 90),
    svg: '<svg width="280px"><g transform="translate(20, 5)"><path d="M0 0h2v60h-2zM4 0h4v60h-4z"/><text>0001234567890</text></g></svg>',
  },
};
const options = { hasQr: true, hasBarcode: true, extraHeaders: ['ชื่อ'] };

function pictureCount(page) {
  return page.node.Resources().lookupMaybe(PDFName.of('XObject'), PDFDict)?.keys().length ?? 0;
}

describe('PDF for chat previews', () => {
  it('paginates rows with QR images and caption-free vector barcodes', async () => {
    const rows = Array.from({ length: 9 }, (_, i) => ({ no: i + 1, value: `000${i + 1}`, extras: ['สมชาย'], codes }));
    const progress = [];
    const blob = await buildExportPdf(rows, options, (done, total) => progress.push([done, total]));
    expect(blob.type).toBe('application/pdf');
    const pdf = await PDFDocument.load(await blob.arrayBuffer());
    expect(pdf.getPages().map(pictureCount)).toEqual([7, 2]);
    expect(progress.at(-1)).toEqual([9, 9]);
  });

  it('continues a long row on later pages and draws its code once', async () => {
    const row = { no: 1, value: '0001234567890', extras: [Array.from({ length: 110 }, () => 'รายละเอียด').join('\n')], codes };
    const blob = await buildExportPdf([row], { ...options, hasBarcode: false });
    const pdf = await PDFDocument.load(await blob.arrayBuffer());
    expect(pdf.getPageCount()).toBeGreaterThan(1);
    expect(pdf.getPages().map(pictureCount)).toEqual([1, ...Array(pdf.getPageCount() - 1).fill(0)]);
  });
});
