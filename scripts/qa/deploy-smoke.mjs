/**
 * Deployment / standalone smoke test (Z-14).
 *
 * With no target URL: builds dist/deped-lesson-plan.html, serves the local
 * site on an ephemeral port, and verifies both the served site and the
 * standalone file. With QA_BASE_URL or a first argument URL, verifies that
 * hosted target only.
 *
 * Checks per target:
 * - assets load (CSS applied, vendor globals, app initialized)
 * - demo kit loads
 * - lesson plan / slides / worksheets render with matching tab counts
 * - plan (.docx), slides (.pptx), and worksheets (.docx) exports download
 * - print media hides chrome and keeps the plan visible
 * - no horizontal page overflow at 1440px and 390px
 * - review notes are present
 * - zero console errors and zero failed requests
 *
 * Usage:
 *   node scripts/qa/deploy-smoke.mjs
 *   node scripts/qa/deploy-smoke.mjs https://example.com/app/
 *   QA_BASE_URL=https://example.com/app/ node scripts/qa/deploy-smoke.mjs
 *   CHROME_PATH=... node scripts/qa/deploy-smoke.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STANDALONE = path.join(ROOT, 'dist', 'deped-lesson-plan.html');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const localAppData = process.env.LOCALAPPDATA || '';
  const pwDir = path.join(localAppData, 'ms-playwright');
  if (fs.existsSync(pwDir)) {
    const dirs = fs
      .readdirSync(pwDir)
      .filter((name) => name.startsWith('chromium-'))
      .sort()
      .reverse();
    for (const dir of dirs) {
      const candidate = path.join(pwDir, dir, 'chrome-win64', 'chrome.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  const fallbacks = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ];
  for (const candidate of fallbacks) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('No Chromium/Chrome/Edge executable found. Set CHROME_PATH.');
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rawUrl = (req.url || '/').split('?')[0];
      const rel = rawUrl === '/' ? '/index.html' : decodeURIComponent(rawUrl);
      const target = path.resolve(ROOT, `.${rel}`);
      if (!target.startsWith(ROOT)) {
        res.writeHead(403).end();
        return;
      }
      fs.readFile(target, (err, data) => {
        if (err) {
          res.writeHead(404).end('Not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

function launchChrome(chromePath, userDataDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      chromePath,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        `--user-data-dir=${userDataDir}`,
        '--remote-debugging-port=0',
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error(`Timed out launching Chrome. Stderr:\n${stderr}`));
    }, 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve({ proc, wsUrl: match[1] });
      }
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }
  async open() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params, msg.sessionId);
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }
  close() {
    this.ws.close();
  }
}

async function evalJs(cdp, sessionId, expression) {
  const res = await cdp.send(
    'Runtime.evaluate',
    { expression, returnByValue: true, awaitPromise: true, userGesture: true },
    sessionId
  );
  if (res.exceptionDetails) {
    throw new Error(`JS exception: ${res.exceptionDetails.text}`);
  }
  return res.result?.value;
}

async function waitFor(fn, timeoutMs = 20000, label = 'condition', intervalMs = 150) {
  const started = Date.now();
  let lastError = null;
  while (Date.now() - started < timeoutMs) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await wait(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${label}${lastError ? `: ${lastError.message}` : ''}`);
}

function listFiles(dir) {
  try {
    return new Set(fs.readdirSync(dir));
  } catch {
    return new Set();
  }
}

async function waitForDownload(dir, before, ext, timeoutMs = 120000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    let files = [];
    try {
      files = fs.readdirSync(dir);
    } catch {
      files = [];
    }
    for (const name of files) {
      if (before.has(name)) continue;
      if (!name.toLowerCase().endsWith(ext)) continue;
      if (name.endsWith('.crdownload') || name.endsWith('.tmp')) continue;
      const full = path.join(dir, name);
      let stat;
      try {
        stat = fs.statSync(full);
      } catch {
        continue;
      }
      if (!stat.isFile() || stat.size <= 1000) continue;
      await wait(120);
      let statAfter;
      try {
        statAfter = fs.statSync(full);
      } catch {
        continue;
      }
      if (statAfter.size === stat.size && statAfter.size > 1000) {
        return { name, size: statAfter.size };
      }
    }
    await wait(150);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${ext} download in ${dir}`);
}

async function setDownloadDir(cdp, sessionId, dir) {
  fs.mkdirSync(dir, { recursive: true });
  try {
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, eventsEnabled: true });
  } catch {
    await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }, sessionId);
  }
}

const NOTES_EVAL = `(() => {
  const picker = document.getElementById('bow-picker');
  if (picker) picker.open = true;
  const info = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      display: s.display,
      width: Math.round(r.width),
      height: Math.round(r.height),
      text: (el.textContent || '').replace(/\\s+/g, ' ').trim(),
    };
  };
  return { bow: info('bow-review-note'), ai: info('ai-review-note') };
})()`;

async function verifyTarget(cdp, target, errorSink, context) {
  const { label, url, mode } = target;
  const dlDir = fs.mkdtempSync(path.join(os.tmpdir(), `lpttx-smoke-${label}-`));
  let targetId = null;
  try {
    const created = await cdp.send('Target.createTarget', { url: 'about:blank' });
    targetId = created.targetId;
    const attached = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const sessionId = attached.sessionId;
    context.activeSession = sessionId;

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Network.enable', {}, sessionId);
    await cdp.send('DOM.enable', {}, sessionId);
    await cdp.send(
      'Emulation.setDeviceMetricsOverride',
      { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
      sessionId
    );
    await setDownloadDir(cdp, sessionId, dlDir);

    const nav = await cdp.send('Page.navigate', { url }, sessionId);
    assert(!nav.errorText, `Navigation failed: ${nav.errorText}`);

    await waitFor(
      async () =>
        evalJs(
          cdp,
          sessionId,
          `document.readyState === 'complete' && Boolean(document.getElementById('btn-demo')) && Boolean(window.docx) && Boolean(window.PptxGenJS)`
        ),
      30000,
      'app initialization'
    );

    // 1. Assets loaded.
    const assets = await evalJs(
      cdp,
      sessionId,
      `(() => {
        const header = document.querySelector('.app-header');
        const headerBg = header ? getComputedStyle(header).backgroundColor : '';
        let ruleCount = 0;
        for (const sheet of document.styleSheets) {
          try {
            ruleCount += (sheet.cssRules || []).length;
          } catch {}
        }
        const resourceNames = performance.getEntriesByType('resource').map((r) => r.name);
        return {
          cssApplied: headerBg === 'rgb(0, 56, 168)',
          ruleCount,
          hasDocx: Boolean(window.docx),
          hasPptx: Boolean(window.PptxGenJS),
          resources: resourceNames.length,
          resourceNames: resourceNames.slice(0, 20),
          inlineRun: document.documentElement.getAttribute('data-inline-run'),
          inlineError: document.documentElement.getAttribute('data-inline-error'),
          appReady: Boolean(document.getElementById('api-status') && document.getElementById('bow-entry')),
        };
      })()`
    );
    assert(assets.cssApplied && assets.ruleCount > 0, 'Stylesheet did not load/apply');
    assert(assets.hasDocx && assets.hasPptx, 'Vendor docx/pptx libraries did not load');
    assert(assets.appReady, 'App controller did not initialize');
    if (mode === 'local') {
      assert(
        assets.resourceNames.some((name) => /\/css\/styles\.css(\?|$)/.test(name)),
        `Served CSS asset missing from loaded resources: ${JSON.stringify(assets.resourceNames)}`
      );
      assert(
        assets.resourceNames.some((name) => /\/js\/app\.js(\?|$)/.test(name)),
        `Served app.js asset missing from loaded resources: ${JSON.stringify(assets.resourceNames)}`
      );
    }
    if (mode === 'standalone') {
      assert(!assets.inlineError, `Standalone inline script error: ${assets.inlineError}`);
      assert(Number(assets.inlineRun) >= 1, 'Standalone inline script did not run');
    }
    console.log(
      `PASS ${label} assets: ${JSON.stringify({
        cssApplied: assets.cssApplied,
        rules: assets.ruleCount,
        docx: assets.hasDocx,
        pptx: assets.hasPptx,
        resources: assets.resources,
        inlineRun: assets.inlineRun,
      })}`
    );

    // 2. Demo kit loads.
    await evalJs(cdp, sessionId, `document.getElementById('btn-demo').click(); true`);
    const demo = await waitFor(
      async () => {
        const data = await evalJs(
          cdp,
          sessionId,
          `(() => {
            const rows = document.querySelectorAll('.plan-table tbody tr').length;
            const dayHeads = document.querySelectorAll('.plan-table thead th.day-head').length;
            const slideCards = document.querySelectorAll('#slides-editor .slide-card').length;
            const wsCards = document.querySelectorAll('#worksheets-editor .worksheet-card').length;
            const slidesCount = document.getElementById('slides-count').textContent.trim();
            const wsCount = document.getElementById('worksheets-count').textContent.trim();
            return {
              rows,
              dayHeads,
              slideCards,
              wsCards,
              slidesCount,
              wsCount,
              emptyHidden: document.getElementById('empty-state').hidden,
            };
          })()`
        );
        return data.rows > 0 && data.slideCards > 0 && data.wsCards > 0 ? data : null;
      },
      30000,
      'demo kit render'
    );
    assert(demo.rows > 0 && demo.dayHeads > 0, `Plan table missing rows/day headers: ${JSON.stringify(demo)}`);
    assert(demo.slideCards > 0 && Number(demo.slidesCount) === demo.slideCards, 'Slides cards/count mismatch');
    assert(demo.wsCards > 0 && Number(demo.wsCount) === demo.wsCards, 'Worksheet cards/count mismatch');
    assert(demo.emptyHidden, 'Empty state still visible after demo load');
    console.log(
      `PASS ${label} demo: ${JSON.stringify({
        planRows: demo.rows,
        dayHeads: demo.dayHeads,
        slideCards: demo.slideCards,
        wsCards: demo.wsCards,
        tabCounts: { slides: demo.slidesCount, worksheets: demo.wsCount },
      })}`
    );

    // 3. Static review notes present.
    const notes = await evalJs(cdp, sessionId, NOTES_EVAL);
    const noteVisible = (info) => Boolean(info && info.display !== 'none' && info.width > 0 && info.height > 0);
    assert(noteVisible(notes.bow) && /drafting reference only/i.test(notes.bow.text), 'BOW review note missing/hidden');
    assert(noteVisible(notes.ai) && /drafting aid only/i.test(notes.ai.text), 'AI review note missing/hidden');
    console.log(`PASS ${label} review-notes: ${JSON.stringify({ bow: noteVisible(notes.bow), ai: noteVisible(notes.ai) })}`);

    // 4. Sections/tabs render and expose enabled export buttons.
    const planTab = await evalJs(
      cdp,
      sessionId,
      `(() => {
        document.querySelector('.tab[data-tab="plan"]').click();
        const btn = document.getElementById('btn-export');
        return {
          active: document.querySelector('.tab[data-tab="plan"]').classList.contains('is-active'),
          panelVisible: !document.getElementById('panel-plan').hidden,
          label: btn.textContent.trim(),
          disabled: btn.disabled,
          printDisabled: document.getElementById('btn-print').disabled,
        };
      })()`
    );
    assert(planTab.active && planTab.panelVisible, 'Lesson plan tab did not activate');
    assert(!planTab.disabled && /Export Plan/i.test(planTab.label), `Plan export button state wrong: ${JSON.stringify(planTab)}`);
    assert(!planTab.printDisabled, 'Print button is disabled on plan tab');

    const slidesTab = await evalJs(
      cdp,
      sessionId,
      `(() => {
        document.querySelector('.tab[data-tab="slides"]').click();
        const btn = document.getElementById('btn-export');
        return {
          panelVisible: !document.getElementById('panel-slides').hidden,
          cards: document.querySelectorAll('#slides-editor .slide-card').length,
          label: btn.textContent.trim(),
          disabled: btn.disabled,
        };
      })()`
    );
    assert(slidesTab.panelVisible && slidesTab.cards > 0, 'Slides section did not render');
    assert(!slidesTab.disabled && /Export Slides/i.test(slidesTab.label), `Slides export button state wrong: ${JSON.stringify(slidesTab)}`);

    const worksheetsTab = await evalJs(
      cdp,
      sessionId,
      `(() => {
        document.querySelector('.tab[data-tab="worksheets"]').click();
        const btn = document.getElementById('btn-export');
        return {
          panelVisible: !document.getElementById('panel-worksheets').hidden,
          cards: document.querySelectorAll('#worksheets-editor .worksheet-card').length,
          label: btn.textContent.trim(),
          disabled: btn.disabled,
        };
      })()`
    );
    assert(worksheetsTab.panelVisible && worksheetsTab.cards > 0, 'Worksheets section did not render');
    assert(
      !worksheetsTab.disabled && /Export Worksheets/i.test(worksheetsTab.label),
      `Worksheets export button state wrong: ${JSON.stringify(worksheetsTab)}`
    );
    console.log(
      `PASS ${label} sections: ${JSON.stringify({
        plan: { rows: demo.rows, export: planTab.label },
        slides: { cards: slidesTab.cards, export: slidesTab.label },
        worksheets: { cards: worksheetsTab.cards, export: worksheetsTab.label },
      })}`
    );

    // 5. Export downloads (plan, slides, worksheets) via real browser downloads.
    const triggerExport = async (part, ext, timeoutMs) => {
      const before = listFiles(dlDir);
      await evalJs(cdp, sessionId, `document.getElementById('btn-export').click(); true`);
      const file = await waitForDownload(dlDir, before, ext, timeoutMs);
      await wait(100);
      return { part, ...file };
    };

    await evalJs(cdp, sessionId, `document.querySelector('.tab[data-tab="plan"]').click(); true`);
    const planDownload = await triggerExport('plan', '.docx', 90000);
    await evalJs(cdp, sessionId, `document.querySelector('.tab[data-tab="slides"]').click(); true`);
    const slidesDownload = await triggerExport('slides', '.pptx', 150000);
    await evalJs(cdp, sessionId, `document.querySelector('.tab[data-tab="worksheets"]').click(); true`);
    const worksheetsDownload = await triggerExport('worksheets', '.docx', 90000);
    const downloads = [planDownload, slidesDownload, worksheetsDownload];
    assert(downloads.every((d) => d.size > 1000), `Export download invalid: ${JSON.stringify(downloads)}`);
    assert(
      planDownload.name.toLowerCase().endsWith('.docx') &&
        slidesDownload.name.toLowerCase().endsWith('.pptx') &&
        worksheetsDownload.name.toLowerCase().endsWith('.docx'),
      `Unexpected export file names: ${JSON.stringify(downloads)}`
    );
    console.log(`PASS ${label} exports: ${JSON.stringify(downloads)}`);

    // 6. Print media hides chrome and review notes, keeps the plan.
    await evalJs(cdp, sessionId, `document.querySelector('.tab[data-tab="plan"]').click(); true`);
    await cdp.send('Emulation.setEmulatedMedia', { media: 'print' }, sessionId);
    const printCheck = await evalJs(
      cdp,
      sessionId,
      `(() => {
        const hiddenSels = [
          '.app-header', '.app-footer', '.form-panel', '.form-actions',
          '.mobile-jump-preview', '.preview-toolbar', '.tabs', '.doc-review-note',
          '.review-note', '#ai-review-note', '#bow-review-note', '.toast'
        ];
        const stillVisible = hiddenSels.filter((sel) => {
          const el = document.querySelector(sel);
          return el && getComputedStyle(el).display !== 'none';
        });
        const planDoc = document.querySelector('.plan-doc');
        return {
          stillVisible,
          planDisplay: planDoc ? getComputedStyle(planDoc).display : 'missing',
          planMinW: planDoc ? getComputedStyle(planDoc).minWidth : 'missing',
        };
      })()`
    );
    await cdp.send('Emulation.setEmulatedMedia', { media: 'screen' }, sessionId);
    assert(printCheck.stillVisible.length === 0, `Elements visible in print: ${printCheck.stillVisible.join(', ')}`);
    assert(printCheck.planDisplay !== 'none' && printCheck.planMinW === '0px', 'Plan document print styles incorrect');
    console.log(`PASS ${label} print-media: ${JSON.stringify(printCheck)}`);

    // 7. No horizontal overflow at desktop and mobile widths.
    const overflowAt = async (width, height, mobile) => {
      await cdp.send(
        'Emulation.setDeviceMetricsOverride',
        { width, height, deviceScaleFactor: 1, mobile },
        sessionId
      );
      await wait(250);
      return evalJs(
        cdp,
        sessionId,
        `Math.max(
          document.documentElement.scrollWidth - document.documentElement.clientWidth,
          document.body.scrollWidth - document.body.clientWidth
        )`
      );
    };
    const desktopOverflow = await overflowAt(1440, 900, false);
    const mobileOverflow = await overflowAt(390, 844, true);
    assert(desktopOverflow <= 0, `Desktop horizontal overflow: ${desktopOverflow}px`);
    assert(mobileOverflow <= 0, `Mobile horizontal overflow: ${mobileOverflow}px`);
    console.log(
      `PASS ${label} overflow: ${JSON.stringify({ desktop1440: desktopOverflow, mobile390: mobileOverflow })}`
    );

    // 8. Zero console errors / failed requests for this target.
    await wait(200);
    assert(errorSink.console.length === 0, `Console errors: ${errorSink.console.join(' | ')}`);
    assert(errorSink.failed.length === 0, `Failed requests: ${errorSink.failed.join(' | ')}`);
    console.log(`PASS ${label} errors: 0 console errors, 0 failed requests`);
  } finally {
    context.activeSession = null;
    if (targetId) {
      await cdp.send('Target.closeTarget', { targetId }).catch(() => {});
    }
    try {
      fs.rmSync(dlDir, { recursive: true, force: true });
    } catch {
      /* ignore locked temp files on exit */
    }
  }
}

async function run() {
  const argUrl = process.argv.slice(2).find((arg) => !arg.startsWith('-'));
  const rawTarget = (process.env.QA_BASE_URL || argUrl || '').trim();
  const failures = [];
  let server = null;
  let proc = null;
  let cdp = null;
  let userDataDir = null;

  try {
    const targets = [];
    if (rawTarget) {
      let parsed;
      try {
        parsed = new URL(rawTarget);
      } catch {
        throw new Error(`Invalid target URL: ${rawTarget}`);
      }
      assert(['http:', 'https:', 'file:'].includes(parsed.protocol), `Unsupported target URL protocol: ${parsed.protocol}`);
      targets.push({ label: 'hosted', url: parsed.href, mode: 'hosted' });
      console.log(`INFO hosted target: ${parsed.href}`);
    } else {
      const build = spawnSync(process.execPath, [path.join(ROOT, 'build', 'inline.mjs')], {
        cwd: ROOT,
        encoding: 'utf8',
      });
      if (build.status !== 0) {
        throw new Error(`Standalone build failed: ${(build.stderr || build.stdout || '').trim()}`);
      }
      const builtLine = (build.stdout || '').trim();
      assert(fs.existsSync(STANDALONE), `Standalone build missing: ${STANDALONE}`);
      const stat = fs.statSync(STANDALONE);
      assert(stat.size > 100000, `Standalone build unexpectedly small: ${stat.size} bytes`);
      console.log(`PASS build-standalone: ${builtLine || `${stat.size} bytes`}`);

      const started = await startStaticServer();
      server = started.server;
      targets.push({ label: 'local-site', url: `${started.url}/`, mode: 'local' });
      targets.push({ label: 'standalone', url: pathToFileURL(STANDALONE).href, mode: 'standalone' });
    }

    const chromePath = findChrome();
    userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lpttx-deploy-smoke-'));
    const launched = await launchChrome(chromePath, userDataDir);
    proc = launched.proc;
    cdp = new CDPClient(launched.wsUrl);
    await cdp.open();

    const context = { activeSession: null };
    let errorSink = { console: [], failed: [] };
    cdp.on('Runtime.consoleAPICalled', (p, sid) => {
      if (sid !== context.activeSession) return;
      if (p.type === 'error') {
        errorSink.console.push((p.args || []).map((a) => a.value || a.description || '').join(' '));
      }
    });
    cdp.on('Runtime.exceptionThrown', (p, sid) => {
      if (sid !== context.activeSession) return;
      errorSink.console.push(p.exceptionDetails?.text || 'uncaught exception');
    });
    cdp.on('Network.responseReceived', (p, sid) => {
      if (sid !== context.activeSession) return;
      if (p.response?.status >= 400 && !p.response?.url?.includes('favicon')) {
        errorSink.failed.push(`${p.response.status} ${p.response.url}`);
      }
    });
    cdp.on('Network.loadingFailed', (p, sid) => {
      if (sid !== context.activeSession) return;
      if (p.canceled) return;
      errorSink.failed.push(`${p.errorText || 'loadingFailed'} ${p.type || ''}`.trim());
    });

    for (const target of targets) {
      errorSink = { console: [], failed: [] };
      context.activeSession = null;
      try {
        await verifyTarget(cdp, target, errorSink, context);
      } catch (error) {
        failures.push(`${target.label}: ${error.message}`);
        console.log(`FAIL ${target.label}: ${error.message}`);
      }
      await wait(150);
    }
  } finally {
    if (cdp) cdp.close();
    if (proc) {
      try {
        proc.kill();
      } catch {
        /* ignore */
      }
    }
    if (server) server.close();
    if (userDataDir) {
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      } catch {
        /* ignore locked temp files on exit */
      }
    }
  }

  if (failures.length) {
    console.log(`FAIL deploy-smoke: ${failures.length} failing target(s).`);
    process.exit(1);
  }
  console.log('PASS deploy-smoke: all targets verified.');
}

run().catch((err) => {
  console.log(`FAIL deploy-smoke: ${err.message}`);
  console.error(err);
  process.exit(1);
});
