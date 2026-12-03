// favicon ที่ Code.js ชี้ไปต้องมีอยู่จริงใน repo และเป็น PNG สี่เหลี่ยมจัตุรัส
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';

describe('favicon', () => {
  it('Code.js points to assets/favicon.png on the main branch of this repo', () => {
    const code = readFileSync('src/server/Code.js', 'utf8');
    const url = code.match(/FAVICON_URL = '([^']+)'/)?.[1];
    expect(url).toMatch(/^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/main\/assets\/favicon\.png$/);
  });

  it('assets/favicon.png is a square PNG with a transparent corner', () => {
    const png = PNG.sync.read(readFileSync('assets/favicon.png'));
    expect(png.width).toBe(png.height);
    expect(png.width).toBeGreaterThanOrEqual(32);
    expect(png.data[3]).toBe(0);
  });
});
