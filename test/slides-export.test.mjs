import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DEMOS } from '../js/demo.js';
import { getTemplate, dayLabelsFor } from '../js/templates.js';
import { normalizeAI, normalizeKit } from '../js/ir.js';
import { unzip } from '../js/pptx-postprocess.js';

function loadPptxGenUmd() {
  const code = readFileSync(new URL('../vendor/pptxgen.bundle.js', import.meta.url), 'utf8');
  const sandbox = {
    console,
    Blob: globalThis.Blob,
    Buffer,
    process,
    setTimeout,
    clearTimeout,
    queueMicrotask,
    TextEncoder,
    TextDecoder,
    URL: globalThis.URL,
  };
  sandbox.window = sandbox;
  sandbox.global = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, {
    importModuleDynamically: (specifier) => import(specifier),
  });
  return sandbox.PptxGenJS;
}

function demoKit() {
  const demo = DEMOS['ilaw-weekly'];
  const template = getTemplate(demo.template);
  const dayLabels = dayLabelsFor(demo.schedule);
  const plan = normalizeAI(demo.ai, demo.meta, template, dayLabels);
  const { slides, worksheets } = normalizeKit(demo.kit, plan);
  return { plan, slides, worksheets, design: null };
}

globalThis.PptxGenJS = loadPptxGenUmd();

const { buildSlidesPptx } = await import('../js/export.js');

test('demo weekly kit exports a real .pptx with title slide, fades, and speaker notes', async () => {
  const { plan, slides, worksheets } = demoKit();
  const { blob } = await buildSlidesPptx({ plan, slides, worksheets, design: null });
  const buffer = new Uint8Array(await blob.arrayBuffer());
  assert.ok(buffer.length > 10_000, 'pptx should not be empty');
  assert.equal(buffer[0], 0x50);
  assert.equal(buffer[1], 0x4b);

  const entries = await unzip(buffer);
  const slideEntries = entries.filter((entry) => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name));
  assert.equal(slideEntries.length, slides.length + 1);

  for (const slide of slideEntries) {
    const xml = new TextDecoder().decode(slide.data);
    assert.ok(xml.includes('<p:fade/>'), `${slide.name} should include a fade transition`);
  }

  const notes = entries.filter((entry) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(entry.name));
  assert.ok(notes.length > 0, 'content slides should carry speaker notes');

  const core = entries.find((entry) => entry.name === 'docProps/core.xml');
  assert.ok(core, 'core properties should exist');
  const coreXml = new TextDecoder().decode(core.data);
  assert.match(coreXml, /Grade 4/);
  assert.match(coreXml, /Araling Panlipunan/);
});