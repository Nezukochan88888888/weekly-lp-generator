import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMOS } from '../js/demo.js';
import { getTemplate, dayLabelsFor, worksheetCodesFor, TEMPLATES } from '../js/templates.js';
import { normalizeAI, normalizeKit, worksheetSyncIssues } from '../js/ir.js';
import { buildKitSchema, buildResponseSchema } from '../js/schema.js';

function demoKit(key) {
  const demo = DEMOS[key];
  const template = getTemplate(demo.template);
  const dayLabels = dayLabelsFor(demo.schedule);
  const plan = normalizeAI(demo.ai, demo.meta, template, dayLabels);
  const kit = normalizeKit(demo.kit, plan);
  return { plan, kit, dayLabels };
}

test('demo kit normalizes slides and worksheets', () => {
  const { kit } = demoKit('ilaw-weekly');
  assert.ok(kit.slides.length >= 6);
  assert.equal(kit.worksheets.length, 4);
  assert.ok(kit.slides.every((slide) => slide.title));
  assert.ok(kit.slides.some((slide) => slide.type === 'divider'));
  assert.ok(kit.slides.some((slide) => slide.worksheetCode === 'WS-1'));
  assert.ok(kit.slides.some((slide) => slide.layout === 'big-idea'));
  assert.ok(kit.slides.some((slide) => slide.layout === 'recap'));
  assert.ok(kit.worksheets.every((sheet) => sheet.items.length === sheet.answerKey.length));
});

test('worksheet sync check passes for the demo plan', () => {
  const { plan, kit } = demoKit('ilaw-weekly');
  assert.deepEqual(worksheetSyncIssues(plan, kit.worksheets), []);
});

test('worksheet sync check reports missing codes', () => {
  const { plan, kit } = demoKit('ilaw-weekly');
  const issues = worksheetSyncIssues(
    plan,
    kit.worksheets.filter((sheet) => sheet.code !== 'WS-2')
  );
  assert.deepEqual(issues, ['WS-2']);
});

test('kit schema contains exactly the requested parts', () => {
  const dayLabels = dayLabelsFor('weekly');
  const both = buildKitSchema({ dayLabels });
  assert.ok(both.properties.slides);
  assert.ok(both.properties.worksheets);
  // Gemini rejects the kit schema with "too many states" when the slides
  // array bounds are unrolled; the target count lives in the description.
  assert.equal(both.properties.slides.minItems, undefined);
  assert.equal(both.properties.slides.maxItems, undefined);
  assert.match(both.properties.slides.description, /slides/);
  assert.deepEqual(both.properties.slides.items.properties.day.enum, dayLabels);
  assert.deepEqual(both.properties.worksheets.items.properties.code.enum, worksheetCodesFor(5));

  const slideProps = both.properties.slides.items.properties;
  assert.ok(slideProps.layout.enum.includes('big-idea'));
  assert.ok(slideProps.layout.enum.includes('recap'));
  assert.equal(slideProps.image.enum, undefined, 'image must not use an enum');
  assert.match(slideProps.image.description, /globe/);
  for (const field of ['layout', 'image']) {
    assert.ok(both.properties.slides.items.required.includes(field), `missing required ${field}`);
  }

  const slidesOnly = buildKitSchema({ dayLabels, worksheets: false });
  assert.ok(slidesOnly.properties.slides);
  assert.equal(slidesOnly.properties.worksheets, undefined);

  const worksheetsOnly = buildKitSchema({ dayLabels, slides: false });
  assert.equal(worksheetsOnly.properties.slides, undefined);
  assert.ok(worksheetsOnly.properties.worksheets);
});

test('single-day kits use WS-1 only', () => {
  assert.deepEqual(worksheetCodesFor(1), ['WS-1']);
});

test('worksheet item cap follows a longer quiz', () => {
  const dayLabels = dayLabelsFor('weekly');
  const five = buildKitSchema({ dayLabels });
  assert.equal(five.properties.worksheets.items.properties.items.maxItems, 12);
  assert.equal(five.properties.worksheets.items.properties.answerKey.maxItems, 12);

  const twenty = buildKitSchema({ dayLabels, quizLength: 20 });
  assert.equal(twenty.properties.worksheets.items.properties.items.maxItems, 20);
  assert.equal(twenty.properties.worksheets.items.properties.answerKey.maxItems, 20);
});

test('normalizeKit tolerates missing or malformed extras', () => {
  const kit = normalizeKit(null, null);
  assert.deepEqual(kit, { slides: [], worksheets: [] });

  const loose = normalizeKit(
    { slides: [{ title: 'Only a title' }], worksheets: [{ code: 'WS-1' }] },
    { days: ['Day 1'] }
  );
  assert.equal(loose.slides.length, 1);
  assert.equal(loose.slides[0].day, 'Day 1');
  assert.equal(loose.slides[0].type, 'content');
  assert.equal(loose.worksheets.length, 0); // no items -> dropped
});

test('normalizeKit keeps illustration and layout overrides', () => {
  const kit = normalizeKit(
    {
      slides: [
        { title: 'With art', image: 'book', layout: 'quote' },
        { title: 'Vocabulary', layout: 'vocabulary' },
        { title: 'Bad layout', layout: 'nope' },
      ],
    },
    { days: ['Day 1'] }
  );
  assert.equal(kit.slides[0].image, 'book');
  assert.equal(kit.slides[0].layout, 'quote');
  assert.equal(kit.slides[1].layout, 'vocabulary');
  assert.equal(kit.slides[2].image, '');
  assert.equal(kit.slides[2].layout, 'auto');
});

test('no schema enum contains an empty value (Gemini rejects them)', () => {
  const visit = (node, path) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.enum)) {
      node.enum.forEach((value, index) => {
        assert.notEqual(value, '', `${path}.enum[${index}] must not be empty`);
      });
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'enum') continue;
      if (Array.isArray(value)) value.forEach((item, i) => visit(item, `${path}.${key}[${i}]`));
      else visit(value, `${path}.${key}`);
    }
  };
  visit(buildKitSchema({ dayLabels: dayLabelsFor('weekly') }), 'kit');
  for (const template of Object.values(TEMPLATES)) {
    visit(buildResponseSchema(template, 5), `plan.${template.id}`);
  }
});
