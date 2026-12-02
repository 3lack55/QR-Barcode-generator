import { describe, it, expect } from 'vitest';
import { describeStatus } from '../src/client/messages.js';

describe('describeStatus', () => {
  it('valid', () => {
    expect(describeStatus({ status: 'valid', id: '1101700230708' }).label).toBe('ถูกต้อง');
  });

  it('format: tells how many digits were found', () => {
    const d = describeStatus({ status: 'format', id: '123456' });
    expect(d.label).toBe('รูปแบบผิด');
    expect(d.detail).toContain('6 หลัก');
  });

  it('format: tells when there are non-digit characters', () => {
    expect(describeStatus({ status: 'format', id: '11017OO230708' }).detail).toContain('ไม่ใช่ตัวเลข');
  });

  it('checksum: tells the expected last digit', () => {
    const d = describeStatus({ status: 'checksum', id: '1101700230705' });
    expect(d.label).toBe('เลขตรวจสอบไม่ตรง');
    expect(d.detail).toContain('8');
  });

  it('duplicate: points to the 1-based row of the first occurrence', () => {
    expect(describeStatus({ status: 'duplicate', duplicateOf: 0 }).label).toBe('ซ้ำกับแถว 1');
  });

  it('scientific: tells how to fix it in Excel', () => {
    expect(describeStatus({ status: 'scientific' }).detail).toContain('Text');
  });

  it('empty', () => {
    expect(describeStatus({ status: 'empty' }).label).toBe('ไม่มีเลขบัตร');
  });
});
