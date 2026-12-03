import { describe, it, expect } from 'vitest';
import { defaultBaseName, cleanFileName, numberedName, exportNames, splitSizes } from '../src/client/filenames.js';

const when = new Date(2026, 11, 3, 10, 41);

describe('cleanFileName', () => {
  it('keeps Thai, spaces and normal punctuation', () => {
    expect(cleanFileName('  ป้ายสินค้า ล็อต 3 (ธ.ค.)  ')).toBe('ป้ายสินค้า ล็อต 3 (ธ.ค.)');
  });

  it('removes characters Windows and macOS refuse in file names', () => {
    expect(cleanFileName('a/b\\c:d*e?f"g<h>i|j')).toBe('a b c d e f g h i j');
    expect(cleanFileName('line\nbreak\ttab')).toBe('line break tab');
  });

  it('drops an extension the user typed, and trailing dots', () => {
    expect(cleanFileName('รายงาน.xlsx')).toBe('รายงาน');
    expect(cleanFileName('รายงาน.PDF', 'pdf')).toBe('รายงาน');
    expect(cleanFileName('รายงาน.zip')).toBe('รายงาน');
    expect(cleanFileName('name...')).toBe('name');
  });

  it('returns empty when nothing usable is left', () => {
    expect(cleanFileName('')).toBe('');
    expect(cleanFileName('  ///  ')).toBe('');
    expect(cleanFileName(undefined)).toBe('');
  });

  it('avoids reserved Windows device names and caps the length', () => {
    expect(cleanFileName('CON')).toBe('CON_');
    expect(cleanFileName('ก'.repeat(150))).toHaveLength(100);
  });
});

describe('exportNames', () => {
  it('uses the export time when no name is given', () => {
    expect(defaultBaseName(when)).toBe('qr-barcode_2026-12-03_1041');
    expect(exportNames({ base: '', count: 1, ext: 'xlsx', when })).toEqual({ files: ['qr-barcode_2026-12-03_1041.xlsx'], archive: '' });
    expect(exportNames({ base: '  ', count: 1, ext: 'pdf', when }).files).toEqual(['qr-barcode_2026-12-03_1041.pdf']);
  });

  it('uses the typed name for a single file', () => {
    expect(exportNames({ base: 'ป้ายสินค้า', count: 1, ext: 'xlsx', when }).files).toEqual(['ป้ายสินค้า.xlsx']);
  });

  it('by default names split files with one name followed by a number that sorts correctly', () => {
    expect(exportNames({ base: 'ป้าย', count: 3, ext: 'xlsx', when })).toEqual({
      files: ['ป้าย_01.xlsx', 'ป้าย_02.xlsx', 'ป้าย_03.xlsx'],
      archive: 'ป้าย.zip',
    });
    expect(numberedName('x', 99, 100)).toBe('x_100');
    expect(numberedName('x', 0, 100)).toBe('x_001');
  });

  it('lets each split file have its own name, falling back to the numbered name when left blank', () => {
    const { files } = exportNames({ base: 'ล็อต', custom: ['สาขา A', '', 'สาขา C.xlsx'], count: 3, ext: 'xlsx', when });
    expect(files).toEqual(['สาขา A.xlsx', 'ล็อต_02.xlsx', 'สาขา C.xlsx']);
  });

  it('never puts two files with the same name in one zip', () => {
    const { files } = exportNames({ base: 'b', custom: ['ชุด', 'ชุด', 'b_03', 'Set', 'set'], count: 5, ext: 'xlsx', when });
    expect(files).toEqual(['ชุด.xlsx', 'ชุด (2).xlsx', 'b_03.xlsx', 'Set.xlsx', 'set (2).xlsx']);
    expect(new Set(files.map((f) => f.toLowerCase())).size).toBe(files.length);
  });
});

describe('splitSizes', () => {
  it('matches how rows are divided between files', () => {
    expect(splitSizes(10, 3)).toEqual([4, 3, 3]);
    expect(splitSizes(2, 5)).toEqual([1, 1]);
    expect(splitSizes(10, 0)).toEqual([10]);
  });
});
