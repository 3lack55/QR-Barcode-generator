import { describe, it, expect } from 'vitest';
import { problemsTsv } from '../src/client/report.js';

const results = [
  { raw: '1101700230708', value: '1101700230708', status: 'valid' },
  { raw: '1101700230708', value: '1101700230708', status: 'duplicate', duplicateOf: 0 },
  { raw: '1.23E+12', value: '1.23E+12', status: 'scientific' },
  { raw: '123', value: '123', status: 'empty' },
];

describe('problemsTsv', () => {
  it('lists only problem rows as tab-separated text with a header', () => {
    const lines = problemsTsv(results).split('\n');
    expect(lines[0]).toBe('แถว\tค่าที่วาง\tปัญหา\tวิธีแก้');
    expect(lines).toHaveLength(4);
    expect(lines[1].split('\t').slice(0, 3)).toEqual(['2', "'1101700230708", 'ซ้ำกับแถว 1']);
    expect(lines[2].split('\t')[2]).toContain('E+');
  });

  it('turns tabs and newlines inside a pasted value into spaces so columns stay aligned', () => {
    const tsv = problemsTsv([{ raw: 'a\tb\nc', value: 'abc', status: 'duplicate', duplicateOf: 0 }]);
    expect(tsv.split('\n')).toHaveLength(2);
    expect(tsv.split('\n')[1].split('\t')[1]).toBe('a b c');
  });

  it("prefixes long numbers with ' so Excel keeps them as text instead of 1.1E+12", () => {
    const lines = problemsTsv(results).split('\n');
    expect(lines[1].split('\t')[1]).toBe("'1101700230708");
    expect(lines[3].split('\t')[1]).toBe('123'); // short numbers are safe
  });

  it('returns only the header when nothing is wrong', () => {
    expect(problemsTsv([results[0]])).toBe('แถว\tค่าที่วาง\tปัญหา\tวิธีแก้');
  });
});
