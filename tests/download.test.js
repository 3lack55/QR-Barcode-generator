import { resolveObjectURL } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveAs } from 'file-saver';
import { inAppBrowser, externalBrowserUrl, shareableExportFile, exportDownloadUrl, startExportDownload } from '../src/client/download.js';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

const iphone = { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit Version/18.0 Safari/604.1', maxTouchPoints: 5 };
const ipad = { userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit Version/18.0 Safari/605.1.15', maxTouchPoints: 5 };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('export download handoff', () => {
  it('keeps an independent, readable URL for the completed file', async () => {
    const file = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    const desktop = { userAgent: 'Chrome', maxTouchPoints: 0 };
    for (const [browser, type] of [[iphone, 'application/octet-stream'], [desktop, 'application/pdf']]) {
      const href = exportDownloadUrl(file, browser);
      try {
        const attachment = resolveObjectURL(href);
        expect(attachment.type).toBe(type);
        expect(await attachment.text()).toBe('%PDF-1.7');
      } finally {
        URL.revokeObjectURL(href);
      }
    }
  });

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

  it('identifies LINE, Facebook and Messenger in-app browser markers', () => {
    for (const browser of [iphone, ipad]) {
      expect(inAppBrowser(browser)).toBeNull();
      expect(inAppBrowser({ ...browser, userAgent: `${browser.userAgent} Line/15.20.0` })).toBe('line');
      expect(inAppBrowser({ ...browser, userAgent: `${browser.userAgent} [FBAN/MessengerForiOS;FBAV/400.0]` })).toBe('meta');
    }
    expect(inAppBrowser({ userAgent: 'Android Chrome Line/15.20.0' })).toBe('line');
    expect(inAppBrowser({ userAgent: 'Android Chrome [FB_IAB/FB4A;FBAV/400.0]' })).toBe('meta');
  });

  it('reopens only Apps Script deployments and omits existing query and fragment data', () => {
    const app = 'https://script.google.com/macros/s/AKfy-example/exec';
    expect(externalBrowserUrl(`${app}?source=line#local`, 'line')).toBe(`${app}?openExternalBrowser=1`);
    expect(externalBrowserUrl(`${app}?source=facebook#local`, 'meta')).toBe(app);
    expect(externalBrowserUrl('https://script.google.com/a/macros/example.com/s/AKfy-example/exec', 'line'))
      .toBe('https://script.google.com/a/macros/example.com/s/AKfy-example/exec?openExternalBrowser=1');
    expect(externalBrowserUrl('https://script.google.com/')).toBeNull();
    expect(externalBrowserUrl('https://script.google.com.evil.example/macros/s/AKfy-example/exec')).toBeNull();
    expect(externalBrowserUrl('')).toBeNull();
  });

  it('offers file sharing only after the browser accepts the actual named file and MIME type', () => {
    const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    const browser = { share: vi.fn(), canShare: vi.fn(() => true) };
    const file = shareableExportFile(blob, 'codes.pdf', browser);
    expect(file).toMatchObject({ name: 'codes.pdf', type: 'application/pdf' });
    expect(browser.canShare).toHaveBeenCalledWith({ files: [file] });
    expect(browser.share).not.toHaveBeenCalled();
    browser.canShare.mockReturnValue(false);
    expect(shareableExportFile(blob, 'codes.pdf', browser)).toBeNull();
  });
});
