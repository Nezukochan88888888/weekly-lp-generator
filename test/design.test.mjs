import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESIGN_THEMES,
  normalizeDesign,
  resolveDesign,
  slideLayoutFor,
} from '../js/design.js';
import {
  dataUriToBytes,
  illustrationForSubject,
  illustrationForSlide,
  illustrationSceneForSubject,
  illustrationIds,
  illustrationSvg,
  svgDataUri,
} from '../js/illustrations.js';

test('normalizeDesign falls back to defaults for junk', () => {
  const design = normalizeDesign(null);
  assert.equal(design.themeId, 'deped-classic');
  assert.equal(design.accent, '');
  assert.equal(design.illustrations.slides, true);
  assert.equal(design.illustrations.plan, false);
  assert.equal(design.aiIllustrations, true);
  assert.equal(design.logo, '');
});

test('normalizeDesign keeps an explicit AI-illustration opt-out', () => {
  assert.equal(normalizeDesign({ aiIllustrations: false }).aiIllustrations, false);
  assert.equal(normalizeDesign({ aiIllustrations: true }).aiIllustrations, true);
});

test('normalizeDesign keeps valid values and rejects invalid ones', () => {
  const design = normalizeDesign({
    themeId: 'forest',
    accent: '#AABBCC',
    illustrations: { plan: true },
    logo: 'data:image/png;base64,abc',
  });
  assert.equal(design.themeId, 'forest');
  assert.equal(design.accent, '#aabbcc');
  assert.equal(design.illustrations.plan, true);
  assert.equal(design.logo, 'data:image/png;base64,abc');

  const bad = normalizeDesign({ themeId: 'nope', accent: 'blue', logo: 'https://example.com/x.png' });
  assert.equal(bad.themeId, 'deped-classic');
  assert.equal(bad.accent, '');
  assert.equal(bad.logo, '');
});

test('normalizeDesign keeps the three deck styles and rejects unknown ones', () => {
  assert.equal(normalizeDesign({ deckStyle: 'storybook' }).deckStyle, 'storybook');
  assert.equal(normalizeDesign({ deckStyle: 'clean' }).deckStyle, 'clean');
  assert.equal(normalizeDesign({ deckStyle: 'full-bleed' }).deckStyle, 'full-bleed');
  assert.equal(normalizeDesign({ deckStyle: 'neon' }).deckStyle, 'storybook');
  assert.equal(normalizeDesign(null).deckStyle, 'storybook');
});

test('normalizeDesign keeps the image source setting', () => {
  assert.equal(normalizeDesign(null).imageSource, 'gemini');
  assert.equal(normalizeDesign({ imageSource: 'auto' }).imageSource, 'auto');
  assert.equal(normalizeDesign({ imageSource: 'gemini' }).imageSource, 'gemini');
  assert.equal(normalizeDesign({ imageSource: 'free' }).imageSource, 'free');
  assert.equal(normalizeDesign({ imageSource: 'nope' }).imageSource, 'gemini');
});

test('resolveDesign applies the accent over the theme', () => {
  const theme = DESIGN_THEMES.find((entry) => entry.id === 'deped-classic');
  const resolved = resolveDesign({ themeId: 'deped-classic', accent: '#123456' });
  assert.equal(resolved.theme.colors.accent, '#123456');
  assert.equal(resolved.theme.colors.primary, theme.colors.primary);
});

test('slideLayoutFor picks auto layouts', () => {
  assert.equal(slideLayoutFor({ type: 'divider' }), 'divider');
  assert.equal(slideLayoutFor({ worksheetCode: 'WS-1' }, { hasImage: true }), 'activity');
  assert.equal(slideLayoutFor({}, { hasImage: true }), 'bullets-image');
  assert.equal(slideLayoutFor({}, { hasImage: false }), 'bullets');
  assert.equal(slideLayoutFor({ title: 'One big idea' }), 'big-idea');
  assert.equal(slideLayoutFor({ layout: 'quote' }), 'quote');
});

test('subject mapping picks a sensible illustration', () => {
  assert.equal(illustrationForSubject('Mathematics', '3'), 'calculator');
  assert.equal(illustrationForSubject('Science', '5'), 'microscope');
  assert.equal(illustrationForSubject('Araling Panlipunan', '4'), 'globe');
  assert.equal(illustrationForSubject('MAPEH', '6'), 'palette');
  assert.equal(illustrationForSubject('', 'K'), 'sun');
  assert.ok(illustrationIds().includes(illustrationForSubject('Unknown subject', '3')));
});

test('subject mapping picks a richer export scene', () => {
  assert.equal(illustrationSceneForSubject('Araling Panlipunan', '4'), 'scene-ap');
  assert.equal(illustrationSceneForSubject('Science', '5'), 'scene-science');
  assert.equal(illustrationSceneForSubject('Mathematics', '5'), 'scene-math');
  assert.equal(illustrationSceneForSubject('English', '3'), 'scene-reading');
  assert.equal(illustrationSceneForSubject('', 'K'), 'scene-kinder');
});

test('slide context overrides a broad subject fallback', () => {
  assert.equal(
    illustrationForSlide({ subject: 'Science', title: 'Parts of the Digestive System', gradeLevel: '8' }),
    'scene-science'
  );
  assert.equal(
    illustrationForSlide({ subject: 'Araling Panlipunan', title: 'Map of Our Neighbors', gradeLevel: '4' }),
    'scene-ap'
  );
  assert.equal(
    illustrationForSlide({ subject: 'Mathematics', title: 'Fractions on a Number Line', gradeLevel: '5' }),
    'scene-math'
  );
});

test('illustration SVG paints theme colors and becomes a data URI', () => {
  const svg = illustrationSvg('book', {
    primary: '#112233',
    accent: '#445566',
    ink: '#000000',
    paper: '#ffffff',
    soft: '#eeeeee',
    highlight: '#ff0000',
  });
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('#112233'));
  assert.ok(svg.includes('#445566'));
  assert.ok(svgDataUri(svg).startsWith('data:image/svg+xml'));
});

test('dataUriToBytes decodes base64', () => {
  const bytes = dataUriToBytes('data:image/png;base64,AAECAw==');
  assert.deepEqual([...bytes], [0, 1, 2, 3]);
});
