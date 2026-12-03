// ปุ่ม/โค้ดข้อมูลจำลองมีเฉพาะตอนพัฒนา (npm run dev) ต้องไม่หลุดไปในเว็บที่ deploy จริง
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { stripDevOnlyPlugin, stripDevOnly } from '../scripts/strip-dev-only.js';

describe('stripDevOnly', () => {
  it('removes elements marked data-dev-only, keeps the rest', () => {
    const html = `<div><button type="button" class="btn" id="a" data-dev-only>ลอง</button><button id="b">จริง</button></div>`;
    expect(stripDevOnly(html)).toBe('<div><button id="b">จริง</button></div>');
  });

  it('removes a marked element that spans several lines', () => {
    const html = `<p>x</p>\n  <button\n    id="a"\n    data-dev-only\n  >ลอง\n  ใช้</button>\n<p>y</p>`;
    expect(stripDevOnly(html)).toBe('<p>x</p>\n  \n<p>y</p>');
  });

  it('runs only for builds', () => {
    expect(stripDevOnlyPlugin().apply).toBe('build');
  });
});

describe('index.html / main.js', () => {
  const html = readFileSync('src/client/index.html', 'utf8');
  const js = readFileSync('src/client/main.js', 'utf8');

  it('leaves no sample-data button in index.html or after build strip', () => {
    const built = stripDevOnly(html);
    expect(html).not.toContain('btn-sample');
    expect(built).not.toContain('btn-sample');
    expect(built).not.toContain('ข้อมูลตัวอย่าง');
  });

  it('never imports the sample generator in main.js', () => {
    expect(js).not.toContain('sample.js');
  });
});
