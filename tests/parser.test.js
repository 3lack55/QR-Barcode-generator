import { describe, it, expect } from 'vitest';
import { parseTable, guessColumn, hasHeaderRow, inputLineInfo, lineLabels } from '../src/client/parser.js';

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

  it('finds the widest row in a paste larger than the argument limit', () => {
    const rows = parseTable('x\n'.repeat(150_000) + 'y\tz');
    expect(rows).toHaveLength(150_001);
    expect(rows[0]).toEqual(['x', '']);
    expect(rows.at(-1)).toEqual(['y', 'z']);
  });

  it('reads Excel-quoted cells that contain newlines, tabs and quotes', () => {
    const text = '"line1\nline2"\tx\n"has\ttab"\t"say ""hi"""';
    expect(parseTable(text)).toEqual([
      ['line1\nline2', 'x'],
      ['has\ttab', 'say "hi"'],
    ]);
  });

  it('keeps an unclosed opening quote as text instead of swallowing the rows after it', () => {
    expect(parseTable('a\n",-.##@%$~`\n062 138\n098 567 7890')).toEqual([
      ['a'], ['",-.##@%$~`'], ['062 138'], ['098 567 7890'],
    ]);
    expect(parseTable('"abc\tx\ny')).toEqual([['"abc', 'x'], ['y', '']]);
  });

  it('keeps typed quotes that Excel would not have added (no tab, newline or quote inside)', () => {
    expect(parseTable('",-.##@%$~` "\nnext')).toEqual([['",-.##@%$~` "'], ['next']]);
    expect(parseTable('"abc"\tx')).toEqual([['"abc"', 'x']]);
  });

  it('treats a closing quote that is not followed by a tab or line break as text', () => {
    expect(parseTable('"line1\nline2" more\nnext')).toEqual([['"line1'], ['line2" more'], ['next']]);
  });

  it('stays fast when many lines start with an unclosed quote', () => {
    const text = '"x\n'.repeat(50_000);
    const started = performance.now();
    expect(parseTable(text)).toHaveLength(50_000);
    expect(performance.now() - started).toBeLessThan(1000);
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

describe('guessColumn', () => {
  it('picks the first column that has any data', () => {
    expect(guessColumn([['', 'A'], ['', 'B']])).toBe(1);
    expect(guessColumn([['x', 'A']])).toBe(0);
  });

  it('falls back to column 0 for an empty table', () => {
    expect(guessColumn([])).toBe(0);
  });
});

describe('hasHeaderRow', () => {
  it('detects a header by common header words', () => {
    expect(hasHeaderRow([['รหัสสินค้า'], ['A-001'], ['A-002']], 0)).toBe(true);
    expect(hasHeaderRow([['Code'], ['X1'], ['X2']], 0)).toBe(true);
    expect(hasHeaderRow([['เลขบัตรประชาชน'], ['1101700230708']], 0)).toBe(true);
  });

  it('detects a text header above a column of numbers', () => {
    expect(hasHeaderRow([['ยอด'], ['100'], ['250'], ['3,000']], 0)).toBe(true);
  });

  it('says no header when the first row looks like the rest', () => {
    expect(hasHeaderRow([['A-001'], ['A-002'], ['A-003']], 0)).toBe(false);
    expect(hasHeaderRow([['SKU-001'], ['สินค้า']], 0)).toBe(false);
    expect(hasHeaderRow([['100'], ['200']], 0)).toBe(false);
  });

  it('says no header for a single row or an empty first cell', () => {
    expect(hasHeaderRow([['รหัส']], 0)).toBe(false);
    expect(hasHeaderRow([[''], ['A']], 0)).toBe(false);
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

  it('keeps the header text and physical line offset for a virtual gutter', () => {
    const lines = inputLineInfo('\n \t\nName\tCode\n' + 'item\n'.repeat(10), true);
    expect(lines.header).toEqual({ index: 2, start: 4, end: 13, text: 'Name\tCode' });
    expect(lines.labels.at(-2)).toBe('10');
    expect(lines.digits).toBe(2);
  });

  it('handles Windows line endings', () => {
    expect(lineLabels('a\r\nb', false)).toEqual(['1', '2']);
  });

  it('returns one label for an empty box', () => {
    expect(lineLabels('', false)).toEqual(['']);
  });
});
