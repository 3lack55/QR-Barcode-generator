import { resolveObjectURL } from 'node:buffer';
import { describe, expect, it, vi } from 'vitest';
import { prepareExportDownload, clearExportDownload } from '../src/client/download.js';

function makeLink() {
  return {
    hidden: true,
    getAttribute(name) { return this[name] ?? null; },
    removeAttribute(name) { delete this[name]; },
  };
}

describe('export download handoff', () => {
  it.each([
    ['iPhone Safari', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit Safari', maxTouchPoints: 5 }, 'codes.xlsx'],
    ['iPad with a desktop user agent', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit Safari', maxTouchPoints: 5 }, 'codes.zip'],
  ])('offers a direct download link on %s', async (_label, browser, filename) => {
    const link = makeLink();
    const bytes = [0x50, 0x4b, 0x03, 0x04];
    expect(prepareExportDownload(link, new Blob([new Uint8Array(bytes)]), filename, browser)).toBe(true);
    try {
      expect(link.hidden).toBe(false);
      expect(link.download).toBe(filename);
      const attachment = resolveObjectURL(link.href);
      expect(attachment.type).toBe('application/octet-stream');
      expect([...new Uint8Array(await attachment.arrayBuffer())]).toEqual(bytes);
    } finally {
      URL.revokeObjectURL(link.href);
    }
  });

  it('keeps automatic downloads on desktop Safari and Android', () => {
    const link = makeLink();
    for (const browser of [
      { userAgent: 'Macintosh; AppleWebKit Safari', maxTouchPoints: 0 },
      { userAgent: 'Linux; Android; AppleWebKit Chrome', maxTouchPoints: 5 },
    ]) {
      expect(prepareExportDownload(link, new Blob([]), 'codes.xlsx', browser)).toBe(false);
      expect(link.hidden).toBe(true);
      expect(link.href).toBeUndefined();
    }
  });

  it('removes the old link while allowing the browser time to finish reading the blob', () => {
    vi.useFakeTimers();
    try {
      const link = makeLink();
      prepareExportDownload(link, new Blob(['data']), 'codes.xlsx', { userAgent: 'iPhone', maxTouchPoints: 5 });
      const url = link.href;
      clearExportDownload(link);
      expect(link.hidden).toBe(true);
      expect(link.href).toBeUndefined();
      expect(link.download).toBeUndefined();
      expect(resolveObjectURL(url)).toBeDefined();
      vi.runAllTimers();
      expect(resolveObjectURL(url)).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
