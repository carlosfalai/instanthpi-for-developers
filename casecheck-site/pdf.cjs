// HTML -> PDF for report delivery.
// 1) @sparticuz/chromium + puppeteer-core — a SELF-CONTAINED Chromium that
//    ships its own shared libraries and needs no build-time browser download
//    or cache-path juggling. Works identically on Render, AWS Elastic
//    Beanstalk, and Lambda (Amazon Linux). This is the reliable path in prod.
// 2) full `puppeteer` (if a system Chrome happens to be installed).
// 3) Edge headless (local Windows dev).
// Returns a Buffer, or null if no engine is available (caller falls back to
// an HTML attachment so a paid customer is never dropped).

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// --- 1) serverless-safe Chromium (Linux prod: Render / EB / Lambda) ---
async function viaSparticuz(html) {
  if (process.platform !== 'linux') return null; // its binary is Linux-only
  let chromium, puppeteer;
  try {
    chromium = require('@sparticuz/chromium');
    if (chromium && chromium.default) chromium = chromium.default; // v149 CJS interop
    puppeteer = require('puppeteer-core');
  } catch (_) { return null; }
  let browser;
  try {
    const baseArgs = Array.isArray(chromium.args) ? chromium.args : [];
    browser = await puppeteer.launch({
      args: [...baseArgs, '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      defaultViewport: chromium.defaultViewport,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless == null ? true : chromium.headless,
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 60000 });
    return Buffer.from(await page.pdf({ format: 'Letter', printBackground: true, preferCSSPageSize: false }));
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

// --- 2) full puppeteer, if a Chrome is present (belt-and-suspenders) ---
async function viaPuppeteer(html) {
  let puppeteer;
  try { puppeteer = require('puppeteer'); } catch (_) { return null; }
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 60000 });
    return Buffer.from(await page.pdf({ format: 'Letter', printBackground: true, preferCSSPageSize: false }));
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

// --- 3) Edge headless (local Windows dev) ---
function viaEdge(html) {
  const edges = [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(p => { try { return fs.existsSync(p); } catch (_) { return false; } });
  if (!edges.length) return null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ccpdf-'));
  const htmlPath = path.join(tmp, 'r.html');
  const pdfPath = path.join(tmp, 'r.pdf');
  try {
    fs.writeFileSync(htmlPath, html);
    execFileSync(edges[0], ['--headless', '--disable-gpu', '--no-pdf-header-footer', '--print-to-pdf=' + pdfPath, 'file:///' + htmlPath.replace(/\\/g, '/')], { timeout: 90000 });
    return fs.readFileSync(pdfPath);
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {}
  }
}

async function htmlToPdf(html) {
  try { const b = await viaSparticuz(html); if (b && b.length) return b; }
  catch (e) { console.error('[pdf] sparticuz chromium failed:', e.message); }
  try { const b = await viaPuppeteer(html); if (b && b.length) return b; }
  catch (e) { console.error('[pdf] puppeteer failed:', e.message); }
  try { const b = viaEdge(html); if (b && b.length) return b; }
  catch (e) { console.error('[pdf] edge failed:', e.message); }
  return null;
}

module.exports = { htmlToPdf };
