import { describe, it, expect } from 'vitest';
import { parseTable, guessIdColumn, hasHeaderRow, lineLabels } from '../src/client/parser.js';

describe('parseTable', () => {
  it('splits Excel copy into rows by newline and columns by tab', () => {
    expect(parseTable('a\tb\nc\td')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('handles Windows CRLF line endings', () => {
    expect(parseTable('a\tb\r\nc\td\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('drops blank lines', () => {
    expect(parseTable('a\n\n  \nb\n\n')).toEqual([['a'], ['b']]);
  });

  it('pads ragged rows to the widest row', () => {
    expect(parseTable('a\tb\tc\nd')).toEqual([
      ['a', 'b', 'c'],
      ['d', '', ''],
    ]);
  });

  it('reads Excel-quoted cells that contain newlines, tabs and quotes', () => {
    const text = '"line1\nline2"\tx\n"has\ttab"\t"say ""hi"""';
    expect(parseTable(text)).toEqual([
      ['line1\nline2', 'x'],
      ['has\ttab', 'say "hi"'],
    ]);
  });

  it('keeps a quote in the middle of an unquoted cell as text', () => {
    expect(parseTable('5" pipe\tb')).toEqual([['5" pipe', 'b']]);
  });

  it('trims surrounding spaces in cells', () => {
    expect(parseTable('  a \t b ')).toEqual([['a', 'b']]);
  });

  it('returns an empty array for empty input', () => {
    expect(parseTable('')).toEqual([]);
    expect(parseTable('\n \n')).toEqual([]);
  });
});

describe('guessIdColumn', () => {
  it('picks the column that looks most like 13-digit ids', () => {
    const rows = [
      ['สมชาย', 'ใจดี', '1-1017-00230-70-8'],
      ['สมหญิง', 'รักงาน', '1234567890121'],
    ];
    expect(guessIdColumn(rows)).toBe(2);
  });

  it('counts Excel scientific notation as an id column', () => {
    const rows = [
      ['1.10170E+12', 'นาย ก'],
      ['1.23457E+12', 'นาย ข'],
    ];
    expect(guessIdColumn(rows)).toBe(0);
  });

  it('falls back to column 0 when nothing looks like an id', () => {
    expect(guessIdColumn([['a', 'b']])).toBe(0);
    expect(guessIdColumn([])).toBe(0);
  });
});

describe('hasHeaderRow', () => {
  it('detects a header when the first id cell is text and later ones are ids', () => {
    const rows = [
      ['ชื่อ', 'เลขบัตรประชาชน'],
      ['นาย ก', '1101700230708'],
    ];
    expect(hasHeaderRow(rows, 1)).toBe(true);
  });

  it('says no header when the first row is already an id', () => {
    const rows = [
      ['นาย ก', '1101700230708'],
      ['นาย ข', '1234567890121'],
    ];
    expect(hasHeaderRow(rows, 1)).toBe(false);
  });

  it('says no header when the first id cell is a typo of a number', () => {
    const rows = [
      ['12345', ''],
      ['1101700230708', ''],
    ];
    expect(hasHeaderRow(rows, 0)).toBe(false);
  });

  it('says no header for a single row', () => {
    expect(hasHeaderRow([['เลขบัตร']], 0)).toBe(false);
  });
});

describe('lineLabels', () => {
  it('numbers each pasted line the same way as the result table', () => {
    expect(lineLabels('a\nb\nc', false)).toEqual(['1', '2', '3']);
  });

  it('leaves the header line unnumbered', () => {
    expect(lineLabels('ชื่อ\na\nb', true)).toEqual(['', '1', '2']);
  });

  it('skips blank lines like the parser does', () => {
    expect(lineLabels('a\n\n  \nb', false)).toEqual(['1', '', '', '2']);
  });

  it('counts the header as the first non-blank line', () => {
    expect(lineLabels('\nชื่อ\na', true)).toEqual(['', '', '1']);
  });

  it('handles Windows line endings', () => {
    expect(lineLabels('a\r\nb', false)).toEqual(['1', '2']);
  });

  it('returns one label for an empty box', () => {
    expect(lineLabels('', false)).toEqual(['']);
  });
});
