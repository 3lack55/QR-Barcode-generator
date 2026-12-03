import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import latin from '@fontsource/anuphan/files/anuphan-latin-400-normal.woff?inline';
import thai from '@fontsource/anuphan/files/anuphan-thai-400-normal.woff?inline';
import latinExt from '@fontsource/anuphan/files/anuphan-latin-ext-400-normal.woff?inline';
import vietnamese from '@fontsource/anuphan/files/anuphan-vietnamese-400-normal.woff?inline';

const PAGE = [595.28, 841.89]; // A4 in points
const MARGIN = 28;
const ROW_TOP = PAGE[1] - 92;
const PAD = 8;
const FONT_SIZE = 10;
const LINE_HEIGHT = 15;
const INK = rgb(0.08, 0.12, 0.2);
const MUTED = rgb(0.30, 0.36, 0.45);
const RULE = rgb(0.81, 0.83, 0.87);
const HEADER = rgb(0.95, 0.96, 0.98);
const BLACK = rgb(0, 0, 0);

async function createTextLayout(pdf) {
  pdf.registerFontkit(fontkit);
  const faces = await Promise.all([latin, thai, latinExt, vietnamese].map(async (asset) => {
    const bytes = Uint8Array.from(atob(asset.slice(asset.indexOf(',') + 1)), (byte) => byte.charCodeAt(0));
    const font = await pdf.embedFont(bytes, { subset: true });
    return { font, characters: new Set(font.getCharacterSet()) };
  }));
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;
  const cache = new Map();

  function glyph(text) {
    if (cache.has(text)) return cache.get(text);
    const points = Array.from(text, (char) => char.codePointAt(0));
    const face = faces.find(({ characters }) => points.every((point) => characters.has(point))) ?? faces[0];
    // Preserve the code points of other scripts while the original code image keeps the exact payload.
    const label = points.every((point) => face.characters.has(point))
      ? text
      : points.map((point) => `[U+${point.toString(16).toUpperCase()}]`).join('');
    const { font } = face;
    const value = { text: label, font, width: font.widthOfTextAtSize(label, 1) };
    cache.set(text, value);
    return value;
  }

  function wrap(text, maxWidth, size = FONT_SIZE) {
    const lines = [];
    for (const paragraph of String(text ?? '').replace(/\t/g, '    ').split(/\r\n|\r|\n/)) {
      const characters = segmenter ? Array.from(segmenter.segment(paragraph), ({ segment }) => segment) : Array.from(paragraph);
      let runs = [];
      let width = 0;
      for (const char of characters) {
        const unit = glyph(char);
        const nextWidth = unit.width * size;
        if (width + nextWidth > maxWidth && runs.length) {
          lines.push(runs);
          runs = [];
          width = 0;
        }
        const last = runs.at(-1);
        if (last?.font === unit.font) last.text += unit.text;
        else runs.push({ text: unit.text, font: unit.font });
        width += nextWidth;
      }
      lines.push(runs);
    }
    return lines;
  }

  function draw(page, runs, x, y, size = FONT_SIZE, color = INK) {
    for (const { text, font } of runs) {
      page.drawText(text, { x, y, size, font, color });
      x += font.widthOfTextAtSize(text, size);
    }
  }

  return { wrap, draw };
}

function barcodeBars(svg) {
  // Use the generated bars alone. The original Barcode PNG can contain the ID as printed text.
  const width = Number(svg?.match(/^<svg\b[^>]*\bwidth="([\d.]+)px"/)?.[1]);
  const group = svg?.match(/<g\b[^>]*\btransform="translate\(([\d.]+),\s*[\d.]+\)"[^>]*><path\b[^>]*\bd="([^"]+)"/);
  const path = group?.[2];
  const height = Number(path?.match(/v([\d.]+)/)?.[1]);
  if (!(width > 0 && height > 0) || !/^(?:M[\d.]+ 0h[\d.]+v[\d.]+h-[\d.]+z)+$/.test(path)) {
    throw new Error('Invalid barcode artwork');
  }
  return { path, width, height, offset: Number(group[1]) };
}

export async function buildExportPdf(rows, options, onProgress) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('QR & Barcode');
  const { wrap, draw } = await createTextLayout(pdf);
  const width = PAGE[0] - MARGIN * 2;
  const columns = [
    { label: 'แถว', width: 50 },
    { label: options.valueHeader || 'ข้อมูล', width: width - 50 - (options.hasQr ? 100 : 0) - (options.hasBarcode ? 208 : 0) },
  ];
  if (options.hasQr) columns.push({ label: 'QR Code', width: 100, kind: 'qr' });
  if (options.hasBarcode) columns.push({ label: 'Barcode', width: 208, kind: 'barcode' });
  const codeColumns = columns.filter(({ kind }) => kind);
  const valueColumn = columns[1];
  let left = MARGIN;
  for (const column of columns) {
    column.x = left;
    left += column.width;
    [column.heading] = wrap(column.label, column.width - PAD * 2);
  }
  const [title] = wrap('QR & Barcode', 220, 19);
  const images = new Map();
  let page;
  let pageNumber = 0;
  let y;

  function newPage() {
    page = pdf.addPage(PAGE);
    draw(page, title, MARGIN, PAGE[1] - 42, 19);
    const [number] = wrap(`หน้า ${++pageNumber}`, 85);
    draw(page, number, PAGE[0] - MARGIN - 64, PAGE[1] - 41, FONT_SIZE, MUTED);
    page.drawRectangle({ x: MARGIN, y: ROW_TOP, width, height: 25, color: HEADER });
    for (const column of columns) draw(page, column.heading, column.x + PAD, ROW_TOP + 8);
    y = ROW_TOP;
  }

  newPage();
  for (const [index, row] of rows.entries()) {
    if (index % 50 === 0) onProgress?.(index, rows.length);
    const valueWidth = valueColumn.width - PAD * 2;
    const lines = wrap(row.value, valueWidth);
    for (const [i, extra] of row.extras.entries()) {
      if (!extra) continue;
      for (const line of wrap(`${options.extraHeaders[i] ?? ''}  ${extra}`, valueWidth)) lines.push(line);
    }

    const pictures = [];
    for (const column of codeColumns) {
      const code = row.codes?.[column.kind];
      if (!code) continue;
      if (column.kind === 'qr') {
        if (!images.has(code.url)) images.set(code.url, await pdf.embedPng(code.url));
        const image = images.get(code.url);
        pictures.push({ column, image, ...image.scaleToFit(column.width - PAD * 2, 84) });
      } else {
        const bars = barcodeBars(code.svg);
        const scale = Math.min((column.width - PAD * 2) / bars.width, 68 / bars.height);
        pictures.push({ column, bars, scale, width: bars.width * scale, height: bars.height * scale });
      }
    }
    const pictureHeight = Math.max(0, ...pictures.map(({ height }) => height));
    const [number] = wrap(row.no, columns[0].width - PAD * 2, 9);
    const fullHeight = Math.max(lines.length * LINE_HEIGHT, pictureHeight) + PAD * 2;
    if (fullHeight > y - MARGIN && fullHeight <= ROW_TOP - MARGIN) newPage();

    let start = 0;
    do {
      const imageHeight = start === 0 ? pictureHeight : 0;
      if (y - MARGIN < Math.max(imageHeight, LINE_HEIGHT) + PAD * 2) newPage();
      const end = Math.min(lines.length, start + Math.floor((y - MARGIN - PAD * 2) / LINE_HEIGHT));
      const height = Math.max((end - start) * LINE_HEIGHT, imageHeight) + PAD * 2;
      draw(page, number, MARGIN + PAD, y - PAD - FONT_SIZE, 9, MUTED);
      for (let i = start; i < end; i++) draw(page, lines[i], valueColumn.x + PAD, y - PAD - FONT_SIZE - (i - start) * LINE_HEIGHT);
      if (start === 0) {
        for (const picture of pictures) {
          const x = picture.column.x + (picture.column.width - picture.width) / 2;
          const bottom = y - (height + picture.height) / 2;
          if (picture.image) {
            page.drawImage(picture.image, { x, y: bottom, width: picture.width, height: picture.height });
          } else {
            page.drawSvgPath(picture.bars.path, {
              x: x + picture.bars.offset * picture.scale,
              y: bottom + picture.height,
              scale: picture.scale,
              color: BLACK,
            });
          }
        }
      }
      y -= height;
      page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE[0] - MARGIN, y }, thickness: 0.6, color: RULE });
      start = end;
    } while (start < lines.length);
  }
  onProgress?.(rows.length, rows.length);
  return new Blob([await pdf.save({ useObjectStreams: false })], { type: 'application/pdf' });
}
