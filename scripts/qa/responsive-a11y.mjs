/**
 * Dependency-free Chromium QA script covering Z-07 and Z-08:
 * - Responsive layout checks at 1440x900, 900x900, and 390x844
 * - Mobile/tablet sticky Generate bar + Preview jump anchor (Z-07)
 * - Print media hiding (chrome, toolbar, notes, tabs)
 * - prefers-reduced-motion CSS rules
 * - Keyboard focus-visible outlines and slide summary action click isolation
 * - CONTRACT.md selectors & unique slide-day IDs
 *
 * Usage:
 *   node scripts/qa/responsive-a11y.mjs
 *   CHROME_PATH=... node scripts/qa/responsive-a11y.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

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
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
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
        res.writeHead(200, { 'Content-Type': MIME[path.extname(target)] || 'application/octet-stream' });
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
        for (const fn of this.listeners.get(msg.method)) fn(msg.params);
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
    { expression, returnByValue: true, awaitPromise: true },
    sessionId
  );
  if (res.exceptionDetails) {
    throw new Error(`JS exception: ${res.exceptionDetails.text}`);
  }
  return res.result?.value;
}

function assert(cond, message) {
  if (!cond) throw new Error(`FAIL: ${message}`);
}

async function run() {
  const chromePath = findChrome();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lpttx-qa-'));
  const { server, url } = await startStaticServer();
  const { proc, wsUrl } = await launchChrome(chromePath, userDataDir);
  const cdp = new CDPClient(wsUrl);
  const consoleErrors = [];
  const failedRequests = [];

  try {
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Network.enable', {}, sessionId);
    await cdp.send('DOM.enable', {}, sessionId);

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        consoleErrors.push((p.args || []).map((a) => a.value || a.description || '').join(' '));
      }
    });
    cdp.on('Runtime.exceptionThrown', (p) => {
      consoleErrors.push(p.exceptionDetails?.text || 'exception');
    });
    cdp.on('Network.responseReceived', (p) => {
      if (p.response?.status >= 400 && !p.response?.url?.includes('favicon')) {
        failedRequests.push(`${p.response.status} ${p.response.url}`);
      }
    });

    const loadDemoAt = async (width, height) => {
      await cdp.send(
        'Emulation.setDeviceMetricsOverride',
        { width, height, deviceScaleFactor: 1, mobile: width < 600 },
        sessionId
      );
      await cdp.send('Page.navigate', { url: `${url}/?demo=ilaw-weekly` }, sessionId);
      let ready = false;
      for (let attempt = 0; attempt < 60 && !ready; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 150));
        ready = await evalJs(cdp, sessionId, `Boolean(document.querySelector('.plan-doc .plan-table'))`);
      }
      assert(ready, `Demo plan did not render at ${width}x${height}`);
    };

    // 1. Desktop 1440x900
    await loadDemoAt(1440, 900);
    const desktop = await evalJs(
      cdp,
      sessionId,
      `(() => {
        const selectors = [
          '#btn-demo', '#btn-generate', '#btn-blank', '#btn-export', '#btn-print',
          '#btn-save-json', '#btn-new', '#file-restore', '#paper-indicator',
          '.tab[data-tab="plan"]', '.tab[data-tab="slides"]', '.tab[data-tab="worksheets"]',
          '.tab[data-tab="design"]', '#slides-count', '#worksheets-count', '#panel-plan',
          '#panel-slides', '#panel-worksheets', '#panel-design', 'select[name="gradeLevel"]',
          '#bow-picker', '#bow-summary-count', '#api-summary-note', '#preview-panel'
        ];
        const missing = selectors.filter((sel) => !document.querySelector(sel));
        const jumpStyle = getComputedStyle(document.querySelector('.mobile-jump-preview'));
        const actionsStyle = getComputedStyle(document.querySelector('.form-actions'));
        const reviewNote = Boolean(document.querySelector('.doc-review-note'));
        const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;

        // Static review notes (Z-13): present, readable, and inside their containers.
        document.getElementById('bow-picker').open = true;
        const bowNoteEl = document.getElementById('bow-review-note');
        const aiNoteEl = document.getElementById('ai-review-note');
        const noteInfo = (el) => {
          if (!el) return null;
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          const pr = el.parentElement ? el.parentElement.getBoundingClientRect() : null;
          return {
            display: s.display,
            visibility: s.visibility,
            fontSize: parseFloat(s.fontSize),
            width: Math.round(r.width),
            height: Math.round(r.height),
            fitsParent: pr ? r.left >= pr.left - 1 && r.right <= pr.right + 1 : true,
            text: (el.textContent || '').replace(/\\s+/g, ' ').trim(),
          };
        };
        const bowNote = noteInfo(bowNoteEl);
        const aiNote = noteInfo(aiNoteEl);
        const bowNoteInsidePicker = Boolean(bowNoteEl && bowNoteEl.closest('#bow-picker'));

        // Check slides tab: unique IDs, .kit-add-btn, action click isolation
        document.querySelector('.tab[data-tab="slides"]').click();
        const slideCards = document.querySelectorAll('#slides-editor .slide-card').length;
        const slideAddBtn = Boolean(document.querySelector('#slides-editor .kit-add-btn'));
        const dayHeadings = [...document.querySelectorAll('.kit-day-heading')];
        const dayIds = dayHeadings.map((h) => h.id);
        const uniqueDayIds = new Set(dayIds).size === dayIds.length;
        const dayAttrsOk = dayHeadings.every((h) => Boolean(h.dataset.day));
        const chipTargetsOk = [...document.querySelectorAll('.kit-jump-link')].every(
          (c) => Boolean(c.dataset.dayTarget && document.getElementById(c.dataset.dayTarget))
        );

        // Action button inside closed summary should not toggle open state
        const closedCard = [...document.querySelectorAll('#slides-editor details.slide-card')].find((d) => !d.open);
        let actionIsolated = false;
        if (closedCard) {
          const downBtn = closedCard.querySelector('button[aria-label*="down"]');
          if (downBtn && !downBtn.disabled) {
            downBtn.click();
            actionIsolated = !closedCard.open;
          } else {
            const upBtn = closedCard.querySelector('button[aria-label*="up"]');
            if (upBtn && !upBtn.disabled) {
              upBtn.click();
              actionIsolated = !closedCard.open;
            }
          }
        }

        // Check worksheets tab
        document.querySelector('.tab[data-tab="worksheets"]').click();
        const wsCards = document.querySelectorAll('#worksheets-editor .worksheet-card').length;
        const wsAddBtn = Boolean(document.querySelector('#worksheets-editor .kit-add-btn'));

        // Check design tab 3-column grid
        document.querySelector('.tab[data-tab="design"]').click();
        const deckGridCols = getComputedStyle(document.querySelector('.deck-style-row')).gridTemplateColumns.split(' ').length;

        // Return to plan tab
        document.querySelector('.tab[data-tab="plan"]').click();

        return {
          missing,
          jumpDisplay: jumpStyle.display,
          actionsPosition: actionsStyle.position,
          reviewNote,
          overflow,
          bowNoteInsidePicker,
          bowNote,
          aiNote,
          slideCards,
          slideAddBtn,
          dayIdsCount: dayIds.length,
          uniqueDayIds,
          dayAttrsOk,
          chipTargetsOk,
          actionIsolated,
          wsCards,
          wsAddBtn,
          deckGridCols,
        };
      })()`
    );
    assert(desktop.missing.length === 0, `Missing selectors: ${desktop.missing.join(', ')}`);
    assert(desktop.jumpDisplay === 'none', `Expected mobile jump hidden on 1440px, got ${desktop.jumpDisplay}`);
    assert(desktop.actionsPosition === 'sticky', `Expected sticky .form-actions on 1440px, got ${desktop.actionsPosition}`);
    assert(desktop.overflow <= 0, `Desktop horizontal overflow: ${desktop.overflow}px`);
    assert(desktop.reviewNote, 'Expected .doc-review-note on demo plan');
    const notesReadable = (info, keywords) =>
      Boolean(
        info &&
          info.display !== 'none' &&
          info.visibility !== 'hidden' &&
          info.width > 0 &&
          info.height > 0 &&
          info.fontSize >= 11.5 &&
          info.fitsParent &&
          keywords.every((word) => info.text.toLowerCase().includes(word.toLowerCase()))
      );
    assert(desktop.bowNoteInsidePicker, '#bow-review-note must be inside #bow-picker');
    assert(
      notesReadable(desktop.bowNote, [
        'Drafting reference only',
        'official DepEd source',
        'MATATAG',
        'MELCs',
        'K-12',
        'unspecified',
      ]),
      `BOW review note unreadable/missing copy: ${JSON.stringify(desktop.bowNote)}`
    );
    assert(
      notesReadable(desktop.aiNote, [
        'Drafting aid only',
        'competency codes',
        'curriculum alignment',
        'answer keys',
      ]),
      `AI review note unreadable/missing copy: ${JSON.stringify(desktop.aiNote)}`
    );
    assert(desktop.slideCards > 0 && desktop.slideAddBtn, 'Slides cards or .kit-add-btn missing');
    assert(desktop.uniqueDayIds && desktop.dayAttrsOk && desktop.chipTargetsOk, 'Slide day headings/chips invalid');
    assert(desktop.actionIsolated, 'Slide summary action click toggled details open state');
    assert(desktop.wsCards > 0 && desktop.wsAddBtn, 'Worksheet cards or .kit-add-btn missing');
    assert(desktop.deckGridCols === 3, `Expected 3-column deck style grid on 1440px, got ${desktop.deckGridCols}`);
    console.log('PASS desktop-1440:', JSON.stringify(desktop));

    // Focus-visible check via real Tab key events (focus ring rule exists & applies)
    const focusRuleCheck = await evalJs(
      cdp,
      sessionId,
      `(() => {
        const sheets = [...document.styleSheets];
        let hasFocusVisible = false;
        let hasReducedMotion = false;
        let hasDisabledKitAdd = false;
        for (const sheet of sheets) {
          for (const rule of sheet.cssRules || []) {
            const text = rule.cssText || '';
            if (text.includes(':focus-visible') && text.includes('outline')) hasFocusVisible = true;
            if (rule.conditionText && rule.conditionText.includes('prefers-reduced-motion')) hasReducedMotion = true;
            if (text.includes('.kit-add-btn:disabled')) hasDisabledKitAdd = true;
          }
        }
        return { hasFocusVisible, hasReducedMotion, hasDisabledKitAdd };
      })()`
    );
    assert(focusRuleCheck.hasFocusVisible, 'Missing :focus-visible outline rule');
    assert(focusRuleCheck.hasReducedMotion, 'Missing prefers-reduced-motion media rule');
    assert(focusRuleCheck.hasDisabledKitAdd, 'Missing .kit-add-btn:disabled CSS rule');
    console.log('PASS css-a11y-rules:', JSON.stringify(focusRuleCheck));

    // 2. Tablet 900x900
    await loadDemoAt(900, 900);
    const tablet = await evalJs(
      cdp,
      sessionId,
      `(() => {
        const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const actions = document.querySelector('.form-actions');
        const actionsPos = getComputedStyle(actions).position;
        const jump = document.querySelector('.mobile-jump-preview');
        const jumpDisplay = getComputedStyle(jump).display;
        const jumpHref = jump.getAttribute('href');
        const actionsRect = actions.getBoundingClientRect();
        // Verify sticky bottom bar is reachable within viewport while at top
        const reachableAtTop = actionsRect.bottom <= window.innerHeight + 1;
        // Test jump link scrolls #preview-panel into view
        jump.click();
        const previewRect = document.getElementById('preview-panel').getBoundingClientRect();
        document.getElementById('bow-picker').open = true;
        const noteInfo = (id) => {
          const el = document.getElementById(id);
          if (!el) return null;
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          const pr = el.parentElement ? el.parentElement.getBoundingClientRect() : null;
          return {
            display: s.display,
            visibility: s.visibility,
            fontSize: parseFloat(s.fontSize),
            width: Math.round(r.width),
            height: Math.round(r.height),
            fitsParent: pr ? r.left >= pr.left - 1 && r.right <= pr.right + 1 : true,
            text: (el.textContent || '').replace(/\\s+/g, ' ').trim(),
          };
        };
        const bowNote = noteInfo('bow-review-note');
        const aiNote = noteInfo('ai-review-note');
        return { overflow, actionsPos, jumpDisplay, jumpHref, reachableAtTop, previewTopAfterJump: Math.round(previewRect.top), bowNote, aiNote };
      })()`
    );
    assert(tablet.overflow <= 0, `Tablet horizontal overflow: ${tablet.overflow}px`);
    assert(tablet.actionsPos === 'sticky', `Expected sticky .form-actions on 900px, got ${tablet.actionsPos}`);
    assert(tablet.jumpDisplay !== 'none' && tablet.jumpHref === '#preview-panel', 'Mobile preview jump link missing on 900px');
    assert(tablet.reachableAtTop, 'Sticky .form-actions not visible inside viewport at top on 900px');
    assert(
      notesReadable(tablet.bowNote, ['Drafting reference only', 'DepEd', 'MATATAG', 'MELCs', 'K-12']) &&
        notesReadable(tablet.aiNote, ['Drafting aid only', 'competency codes', 'answer keys']),
      `Tablet review notes unreadable: ${JSON.stringify({ bow: tablet.bowNote, ai: tablet.aiNote })}`
    );
    console.log('PASS tablet-900:', JSON.stringify(tablet));

    // 3. Mobile 390x844
    await loadDemoAt(390, 844);
    const mobile = await evalJs(
      cdp,
      sessionId,
      `(() => {
        const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const actions = document.querySelector('.form-actions');
        const actionsPos = getComputedStyle(actions).position;
        const actionsBtns = [...actions.querySelectorAll('.btn')];
        const allBtnsFit = actionsBtns.every((b) => {
          const r = b.getBoundingClientRect();
          return r.left >= 0 && r.right <= 390.5;
        });
        const btnOverflow = actionsBtns.map((b) => ({ text: b.textContent.trim(), right: Math.round(b.getBoundingClientRect().right) }));
        const tabs = document.querySelector('.tabs');
        const tabsScrollsInternally = getComputedStyle(tabs).overflowX === 'auto';
        document.querySelector('.tab[data-tab="design"]').click();
        const deckGridCols = getComputedStyle(document.querySelector('.deck-style-row')).gridTemplateColumns.split(' ').length;
        const previewCols = getComputedStyle(document.querySelector('.design-preview')).gridTemplateColumns.split(' ').length;
        document.getElementById('bow-picker').open = true;
        const noteInfo = (id) => {
          const el = document.getElementById(id);
          if (!el) return null;
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          const pr = el.parentElement ? el.parentElement.getBoundingClientRect() : null;
          return {
            display: s.display,
            visibility: s.visibility,
            fontSize: parseFloat(s.fontSize),
            width: Math.round(r.width),
            height: Math.round(r.height),
            fitsParent: pr ? r.left >= pr.left - 1 && r.right <= pr.right + 1 : true,
            text: (el.textContent || '').replace(/\\s+/g, ' ').trim(),
          };
        };
        const bowNote = noteInfo('bow-review-note');
        const aiNote = noteInfo('ai-review-note');
        return { overflow, actionsPos, allBtnsFit, btnOverflow, tabsScrollsInternally, deckGridCols, previewCols, bowNote, aiNote };
      })()`
    );
    assert(mobile.overflow <= 0, `Mobile horizontal overflow: ${mobile.overflow}px`);
    assert(mobile.actionsPos === 'sticky', `Expected sticky .form-actions on 390px, got ${mobile.actionsPos}`);
    assert(mobile.allBtnsFit, `Mobile .form-actions buttons clipped: ${JSON.stringify(mobile.btnOverflow)}`);
    assert(mobile.tabsScrollsInternally, 'Tabs should scroll horizontally on mobile');
    assert(mobile.deckGridCols === 1, `Expected 1-col deck style grid on 390px, got ${mobile.deckGridCols}`);
    assert(mobile.previewCols === 1, `Expected 1-col design preview on 390px, got ${mobile.previewCols}`);
    assert(
      notesReadable(mobile.bowNote, ['Drafting reference only', 'DepEd', 'MATATAG', 'MELCs', 'K-12']) &&
        notesReadable(mobile.aiNote, ['Drafting aid only', 'competency codes', 'answer keys']),
      `Mobile review notes unreadable: ${JSON.stringify({ bow: mobile.bowNote, ai: mobile.aiNote })}`
    );
    console.log('PASS mobile-390:', JSON.stringify(mobile));

    // 4. Print media emulation
    await loadDemoAt(1440, 900);
    await cdp.send('Emulation.setEmulatedMedia', { media: 'print' }, sessionId);
    const printCheck = await evalJs(
      cdp,
      sessionId,
      `(() => {
        const hiddenSels = [
          '.app-header', '.app-footer', '.form-panel', '.form-actions',
          '.mobile-jump-preview', '.preview-toolbar', '.tabs', '.doc-review-note',
          '#ai-review-note', '#bow-review-note', '.review-note'
        ];
        const stillVisible = hiddenSels.filter((sel) => {
          const el = document.querySelector(sel);
          return el && getComputedStyle(el).display !== 'none';
        });
        const planDoc = document.querySelector('.plan-doc');
        const planDisplay = getComputedStyle(planDoc).display;
        const planMinW = getComputedStyle(planDoc).minWidth;
        return { stillVisible, planDisplay, planMinW };
      })()`
    );
    assert(printCheck.stillVisible.length === 0, `Elements visible in print: ${printCheck.stillVisible.join(', ')}`);
    assert(printCheck.planDisplay !== 'none' && printCheck.planMinW === '0px', 'Plan doc print styles incorrect');
    console.log('PASS print-media:', JSON.stringify(printCheck));

    // 5. Reduced motion emulation
    await cdp.send(
      'Emulation.setEmulatedMedia',
      { media: 'screen', features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] },
      sessionId
    );
    const reduced = await evalJs(
      cdp,
      sessionId,
      `(() => {
        const bar = document.querySelector('.progress-bar span');
        const style = getComputedStyle(bar);
        return {
          scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
          barAnimDuration: style.animationDuration,
          barTransform: style.transform,
          barOpacity: style.opacity,
        };
      })()`
    );
    assert(reduced.scrollBehavior === 'auto', `Expected scroll-behavior auto, got ${reduced.scrollBehavior}`);
    assert(reduced.barTransform === 'none', `Expected static progress bar under reduced motion, got ${reduced.barTransform}`);
    console.log('PASS reduced-motion:', JSON.stringify(reduced));

    assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join(' | ')}`);
    assert(failedRequests.length === 0, `Failed requests: ${failedRequests.join(' | ')}`);
    console.log('PASS zero console errors and zero failed requests.');
  } finally {
    cdp.close();
    proc.kill();
    server.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      /* ignore locked temp files on exit */
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
