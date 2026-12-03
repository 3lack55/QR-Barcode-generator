import { resolveObjectURL } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveAs } from 'file-saver';
import { isLineIosBrowser, lineExternalBrowserUrl, startExportDownload } from '../src/client/download.js';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

const iphone = { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit Version/18.0 Safari/604.1', maxTouchPoints: 5 };
const ipad = { userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit Version/18.0 Safari/605.1.15', maxTouchPoints: 5 };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('export download handoff', () => {
  it.each([[iphone, 'codes.xlsx'], [ipad, 'codes.zip']])('automatically clicks an attached download link on iOS', async (browser, filename) => {
    vi.useFakeTimers();
    const link = { click: vi.fn(), remove: vi.fn() };
    const append = vi.fn();
    vi.stubGlobal('document', { createElement: vi.fn(() => link), body: { append } });
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);

    startExportDownload(new Blob([bytes]), filename, browser);

    expect(append).toHaveBeenCalledWith(link);
    expect(append).toHaveBeenCalledBefore(link.click);
    expect(link.click).toHaveBeenCalledOnce();
    expect(link.remove).toHaveBeenCalledOnce();
    expect(link.download).toBe(filename);
    expect(saveAs).not.toHaveBeenCalled();
    const attachment = resolveObjectURL(link.href);
    expect(attachment.type).toBe('application/octet-stream');
    expect(new Uint8Array(await attachment.arrayBuffer())).toEqual(bytes);
    vi.runAllTimers();
    expect(resolveObjectURL(link.href)).toBeUndefined();
  });

  it('keeps the standard desktop and Android download path', () => {
    const blob = new Blob(['data']);
    for (const browser of [
      { ...ipad, maxTouchPoints: 0 },
      { userAgent: 'Linux; Android; AppleWebKit Chrome', maxTouchPoints: 5 },
    ]) {
      startExportDownload(blob, 'codes.xlsx', browser);
    }
    expect(saveAs).toHaveBeenCalledTimes(2);
    expect(saveAs).toHaveBeenLastCalledWith(blob, 'codes.xlsx');
  });

  it('only applies the LINE workaround on iOS, including iPad desktop mode', () => {
    for (const browser of [iphone, ipad]) {
      expect(isLineIosBrowser(browser)).toBe(false);
      expect(isLineIosBrowser({ ...browser, userAgent: `${browser.userAgent} Line/15.20.0` })).toBe(true);
    }
    expect(isLineIosBrowser({ userAgent: 'Android Chrome Line/15.20.0', maxTouchPoints: 5 })).toBe(false);
  });

  it('reopens only Apps Script deployments and omits existing query and fragment data', () => {
    const app = 'https://script.google.com/macros/s/AKfy-example/exec';
    expect(lineExternalBrowserUrl(`${app}?source=line#local`)).toBe(`${app}?openExternalBrowser=1`);
    expect(lineExternalBrowserUrl('https://script.google.com/a/macros/example.com/s/AKfy-example/exec'))
      .toBe('https://script.google.com/a/macros/example.com/s/AKfy-example/exec?openExternalBrowser=1');
    expect(lineExternalBrowserUrl('https://script.google.com/')).toBeNull();
    expect(lineExternalBrowserUrl('https://script.google.com.evil.example/macros/s/AKfy-example/exec')).toBeNull();
    expect(lineExternalBrowserUrl('')).toBeNull();
  });
});
