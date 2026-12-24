import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DEMOS } from '../js/demo.js';
import { getTemplate, dayLabelsFor } from '../js/templates.js';
import { normalizeAI } from '../js/ir.js';

// The vendored docx build is a UMD file; evaluate it in a sandbox to get the
// library object, then expose it the same way the browser does.
function loadDocxUmd() {
  const code = readFileSync(new URL('../vendor/docx.umd.js', import.meta.url), 'utf8');
  const sandbox = {
    module: { exports: {} },
    exports: {},
    console,
    TextEncoder,
    TextDecoder,
    Blob: globalThis.Blob,
    URL: globalThis.URL,
    crypto: globalThis.crypto,
    Buffer,
    process,
    setTimeout,
    clearTimeout,
    queueMicrotask,
  };
  sandbox.exports = sandbox.module.exports;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox);
  return sandbox.module.exports;
}

const docxLib = loadDocxUmd();
globalThis.docx = docxLib;

const { buildLessonDocx, isLandscape, vocabularyEntries, comparisonColumns } = await import(
  '../js/export.js'
);
const { buildWorksheetsDocx } = await import('../js/export.js');

function demoIR(key) {
  const demo = DEMOS[key];
  const template = getTemplate(demo.template);
  const dayLabels = dayLabelsFor(demo.schedule);
  return normalizeAI(demo.ai, demo.meta, template, dayLabels);
}

async function assertValidDocx(ir) {
  const doc = buildLessonDocx(ir, { paper: 'A4' });
  const buffer = await docxLib.Packer.toBuffer(doc);
  assert.ok(buffer.length > 1000, 'docx should not be empty');
  assert.equal(buffer[0], 0x50, 'zip magic P');
  assert.equal(buffer[1], 0x4b, 'zip magic K');
  return buffer;
}

test('weekly ILAW plan exports as a real .docx', async () => {
  await assertValidDocx(demoIR('ilaw-weekly'));
});

test('daily 4As plan exports as a real .docx', async () => {
  await assertValidDocx(demoIR('4as-daily'));
});

test('blank form exports too', async () => {
  const { blankIR } = await import('../js/ir.js');
  const meta = { template: 'dll', templateName: 'DLL' };
  const ir = blankIR(meta, getTemplate('dll'), dayLabelsFor('weekly'));
  await assertValidDocx(ir);
});

test('landscape for weekly, portrait for daily', async () => {
  assert.equal(isLandscape(demoIR('ilaw-weekly')), true);
  assert.equal(isLandscape(demoIR('4as-daily')), false);
});

test('vocabulary and comparison helpers parse labeled bullets', () => {
  assert.deepEqual(vocabularyEntries(['Neighbor: a place nearby', 'Just a term']), [
    { term: 'Neighbor', detail: 'a place nearby' },
    { term: 'Just a term', detail: '' },
  ]);
  assert.deepEqual(comparisonColumns(['Benefit: fishing and trade', 'Challenge: typhoons']), [
    { label: 'Benefit', detail: 'fishing and trade' },
    { label: 'Challenge', detail: 'typhoons' },
  ]);
  assert.deepEqual(comparisonColumns(['No label here']), [
    { label: 'Column 1', detail: 'No label here' },
  ]);
});

test('worksheets export builds a real .docx', async () => {
  const { normalizeKit } = await import('../js/ir.js');
  const plan = demoIR('ilaw-weekly');
  const kit = normalizeKit(DEMOS['ilaw-weekly'].kit, plan);
  const doc = buildWorksheetsDocx({ plan, ...kit }, { paper: 'A4' });
  const buffer = await docxLib.Packer.toBuffer(doc);
  assert.ok(buffer.length > 1000);
  assert.equal(buffer[0], 0x50);
  assert.equal(buffer[1], 0x4b);
});

test('a newly added empty worksheet still exports a valid .docx', async () => {
  const plan = demoIR('ilaw-weekly');
  const worksheets = [
    { code: 'WS-1', title: 'New worksheet', directions: '', items: [], answerKey: [] },
  ];
  const doc = buildWorksheetsDocx({ plan, worksheets }, { paper: 'A4' });
  const buffer = await docxLib.Packer.toBuffer(doc);
  assert.ok(buffer.length > 1000);
  assert.equal(buffer[0], 0x50);
  assert.equal(buffer[1], 0x4b);
});

test('themed plan with a header illustration still builds a real .docx', async () => {
  const { DEFAULT_DESIGN } = await import('../js/design.js');
  const png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const doc = buildLessonDocx(demoIR('ilaw-weekly'), {
    paper: 'A4',
    design: { ...DEFAULT_DESIGN, themeId: 'playful-kinder' },
    images: { header: png },
  });
  const buffer = await docxLib.Packer.toBuffer(doc);
  assert.ok(buffer.length > 1000);
  assert.equal(buffer[0], 0x50);
  assert.equal(buffer[1], 0x4b);
});
