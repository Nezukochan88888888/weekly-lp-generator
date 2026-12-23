import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addFadeTransitions,
  injectFadeTransition,
  unzip,
  zip,
} from '../js/pptx-postprocess.js';

const SLIDE_XML =
  '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld/><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';

test('injectFadeTransition adds one fade after clrMapOvr and is idempotent', () => {
  const once = injectFadeTransition(SLIDE_XML);
  assert.ok(once.includes('<p:transition spd="med"><p:fade/></p:transition>'));
  assert.ok(once.indexOf('</p:clrMapOvr>') < once.indexOf('<p:transition'));
  assert.equal(injectFadeTransition(once), once);
});

test('injectFadeTransition falls back to the end of the slide', () => {
  const xml = '<p:sld><p:cSld/></p:sld>';
  const out = injectFadeTransition(xml);
  assert.ok(out.includes('<p:fade/>'));
  assert.ok(out.endsWith('</p:sld>'));
});

test('zip round-trips entries', async () => {
  const entries = [
    { name: 'ppt/slides/slide1.xml', data: new TextEncoder().encode(SLIDE_XML) },
    { name: 'docProps/core.xml', data: new TextEncoder().encode('<core/>') },
  ];
  const bytes = await zip(entries);
  const back = await unzip(bytes);
  assert.deepEqual(
    back.map((entry) => entry.name),
    entries.map((entry) => entry.name)
  );
  assert.equal(new TextDecoder().decode(back[0].data), SLIDE_XML);
});

test('addFadeTransitions edits every slide and leaves other parts alone', async () => {
  const entries = [
    { name: 'ppt/slides/slide1.xml', data: new TextEncoder().encode(SLIDE_XML) },
    { name: 'ppt/slides/slide2.xml', data: new TextEncoder().encode(SLIDE_XML) },
    { name: 'ppt/slides/_rels/slide1.xml.rels', data: new TextEncoder().encode('<rels/>') },
  ];
  const blob = new Blob([await zip(entries)]);
  const out = await addFadeTransitions(blob);
  const back = await unzip(new Uint8Array(await out.arrayBuffer()));
  const slides = back.filter((entry) => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name));
  assert.equal(slides.length, 2);
  for (const slide of slides) {
    assert.ok(new TextDecoder().decode(slide.data).includes('<p:fade/>'));
  }
  const rels = back.find((entry) => entry.name === 'ppt/slides/_rels/slide1.xml.rels');
  assert.equal(new TextDecoder().decode(rels.data), '<rels/>');
});

test('addFadeTransitions rejects packages without slides', async () => {
  const blob = new Blob([await zip([{ name: 'a.txt', data: new TextEncoder().encode('a') }])]);
  await assert.rejects(() => addFadeTransitions(blob), /No slide XML/);
});
