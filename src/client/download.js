import { saveAs } from 'file-saver';

function isAppleMobile({ userAgent, maxTouchPoints }) {
  // iPad Safari can advertise a Mac user agent when requesting desktop sites.
  return /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function inAppBrowser(browser = navigator) {
  const ua = browser.userAgent;
  if (/\bLine\//i.test(ua)) return 'line';
  if (/\b(?:FBAN|FBAV|FB_IAB)\//i.test(ua)) return 'meta';
  return null;
}

export function externalBrowserUrl(value, app) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const deploymentPath = /^\/(?:a\/macros\/[^/]+\/s|macros\/s)\/[\w-]+\/(?:exec|dev)\/?$/;
  if (url.origin !== 'https://script.google.com' || !deploymentPath.test(url.pathname)) return null;
  return `${url.origin}${url.pathname}${app === 'line' ? '?openExternalBrowser=1' : ''}`;
}

export function shareableExportFile(blob, name, browser = navigator) {
  if (typeof browser.share !== 'function' || typeof browser.canShare !== 'function') return null;
  try {
    const file = new File([blob], name, { type: blob.type });
    return browser.canShare({ files: [file] }) ? file : null;
  } catch {
    return null;
  }
}

export function exportDownloadUrl(blob, browser = navigator) {
  // Generic bytes keep iOS from opening a native document preview instead of downloading.
  const attachment = isAppleMobile(browser) ? blob.slice(0, blob.size, 'application/octet-stream') : blob;
  return URL.createObjectURL(attachment);
}

export function startExportDownload(blob, name, browser = navigator) {
  if (!isAppleMobile(browser)) {
    saveAs(blob, name);
    return;
  }

  const url = exportDownloadUrl(blob, browser);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // iOS can keep reading the blob after the click returns.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
