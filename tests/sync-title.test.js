// ชื่อแท็บของ Web App มาจาก .setTitle() ใน Code.js ไม่ใช่ <title> ใน index.html
// ตอน build จึงต้องคัดลอกชื่อจาก index.html ไปใส่ Code.js ให้ตรงกันเสมอ
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { pageTitle, syncTitle } from '../scripts/sync-title.js';

describe('pageTitle', () => {
  it('reads <title> and decodes HTML entities', () => {
    expect(pageTitle('<head><title>QR &amp; Barcode Generator</title></head>')).toBe('QR & Barcode Generator');
  });

  it('throws when there is no <title>', () => {
    expect(() => pageTitle('<head></head>')).toThrow();
  });
});

describe('syncTitle', () => {
  const code = "  return HtmlService.createHtmlOutputFromFile('index')\n    .setTitle('ชื่อเก่า')\n    .addMetaTag('viewport', 'x');";

  it('replaces the setTitle argument with the page title', () => {
    expect(syncTitle(code, 'QR & Barcode Generator')).toContain(".setTitle('QR & Barcode Generator')");
    expect(syncTitle(code, 'QR & Barcode Generator')).not.toContain('ชื่อเก่า');
  });

  it("escapes quotes and backslashes so Code.js stays valid", () => {
    expect(syncTitle(code, "It's a\\b")).toContain(".setTitle('It\\'s a\\\\b')");
  });

  it('throws when Code.js has no setTitle', () => {
    expect(() => syncTitle('function doGet() {}', 'x')).toThrow();
  });

  it('works on the real Code.js and index.html', () => {
    const real = syncTitle(readFileSync('src/server/Code.js', 'utf8'), pageTitle(readFileSync('src/client/index.html', 'utf8')));
    expect(real).toContain('.setTitle(');
  });
});
