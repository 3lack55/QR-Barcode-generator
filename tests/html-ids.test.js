// กันบั๊ก: ถ้าลบ element ใน index.html ที่ main.js ใช้อยู่ หน้าเว็บจะ error แล้วหยุดทำงานทั้งหน้า
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const html = readFileSync('src/client/index.html', 'utf8');
const js = readFileSync('src/client/main.js', 'utf8');

// element ที่ไม่บังคับ: main.js ต้องเช็กก่อนใช้ (ลบออกจาก HTML ได้โดยหน้าเว็บไม่พัง)
const OPTIONAL = new Set(['generate-note']);

const usedIds = [...new Set([...js.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]))];

describe('index.html has every element main.js needs', () => {
  it.each(usedIds.filter((id) => !OPTIONAL.has(id)))('#%s exists', (id) => {
    expect(html).toContain(`id="${id}"`);
  });

  it.each([...OPTIONAL])('optional #%s falls back to a detached element so writes never crash', (id) => {
    expect(js).toMatch(new RegExp(`\\$\\('${id}'\\) \\|\\| document\\.createElement\\(`));
  });
});
