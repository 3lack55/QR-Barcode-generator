// PDPA: ข้อมูลต้องไม่ออกจาก browser ของผู้ใช้ และ server ต้องไม่เก็บอะไร
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { cspPlugin, CSP } from '../scripts/csp-plugin.js';

const read = (p) => readFileSync(path.resolve(p), 'utf8');
const clientFiles = readdirSync('src/client').filter((f) => f.endsWith('.js'));

describe('client code', () => {
  it.each(clientFiles)('%s makes no network requests', (f) => {
    const src = read(`src/client/${f}`);
    for (const api of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'google.script', 'importScripts']) {
      expect(src, `${f} uses ${api}`).not.toContain(api);
    }
  });

  it('loads no external scripts, styles or fonts in index.html', () => {
    const html = read('src/client/index.html');
    expect(html).not.toMatch(/(src|href)=["']https?:/);
  });
});

describe('server code (Code.js)', () => {
  const code = read('src/server/Code.js');

  it('only serves the page', () => {
    expect(code).toContain('function doGet');
    expect(code).not.toContain('function doPost');
  });

  it('stores, logs and sends nothing', () => {
    for (const api of [
      'Logger', 'console.', 'PropertiesService', 'CacheService', 'SpreadsheetApp',
      'DriveApp', 'UrlFetchApp', 'MailApp', 'GmailApp', 'google.script',
    ]) {
      expect(code, `Code.js uses ${api}`).not.toContain(api);
    }
  });

  it('refuses to be framed by other sites', () => {
    expect(code).toContain('XFrameOptionsMode.DEFAULT');
  });

  it('provides the public deployment URL even when the app runs in an Apps Script iframe', () => {
    let html = '<html lang="th"><head></head><body></body></html>';
    const page = {
      setTitle() { return this; },
      addMetaTag() { return this; },
      setFaviconUrl(url) { this.favicon = url; return this; },
      setXFrameOptionsMode() { return this; },
      getContent: () => html,
      setContent: (value) => { html = value; },
    };
    const deployment = 'https://script.google.com/macros/s/AKfy-example/exec';
    const app = runInNewContext(`${code}\ndoGet()`, {
      HtmlService: { createHtmlOutputFromFile: () => page, XFrameOptionsMode: { DEFAULT: 0 } },
      ScriptApp: { getService: () => ({ getUrl: () => deployment }) },
    });
    expect(app).toBe(page);
    expect(page.favicon).toBe('https://raw.githubusercontent.com/3lack55/QR-Barcode-generator/main/assets/favicon.png');
    expect(html).toContain(`<html lang="th" data-app-url="${deployment}">`);
  });
});

describe('Content-Security-Policy injected at build', () => {
  it('blocks every outgoing connection and form post', () => {
    expect(CSP).toContain("connect-src 'none'");
    expect(CSP).toContain("form-action 'none'");
    expect(CSP).toContain("object-src 'none'");
  });

  it('still allows the generated images (data: and blob:)', () => {
    expect(CSP).toMatch(/img-src [^;]*data:/);
    expect(CSP).toMatch(/img-src [^;]*blob:/);
  });

  it('allows the inline Excel worker without permitting remote worker scripts', () => {
    expect(CSP.split('; ')).toContain('worker-src blob:');
  });

  it('adds the meta tag right after <head> and only for builds', () => {
    const plugin = cspPlugin();
    expect(plugin.apply).toBe('build');
    const out = plugin.transformIndexHtml('<html><head><meta charset="UTF-8" /></head></html>');
    expect(out).toContain(`<head><meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
  });
});

describe('Apps Script manifest', () => {
  const manifest = JSON.parse(read('src/server/appsscript.json'));

  // เปิดให้ใครมีลิงก์ก็ใช้ได้โดยไม่ต้อง login (เจ้าของตัดสินใจ 2026-12-03)
  // ปลอดภัยเพราะรันในชื่อผู้ deploy, ไม่ขอสิทธิ์ใด ๆ และ server ไม่รับ/เก็บข้อมูล
  it('is open to anyone with the link, without Google sign-in', () => {
    expect(manifest.webapp.access).toBe('ANYONE_ANONYMOUS');
    expect(manifest.webapp.executeAs).toBe('USER_DEPLOYING');
  });

  it('requests no extra OAuth scopes', () => {
    expect(manifest.oauthScopes ?? []).toEqual([]);
  });
});
