import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES } from '../js/templates.js';
import { buildResponseSchema, buildKitSchema } from '../js/schema.js';

test('every template builds a valid schema for daily and weekly', () => {
  for (const template of Object.values(TEMPLATES)) {
    for (const dayCount of [1, 5]) {
      const schema = buildResponseSchema(template, dayCount);
      assert.equal(schema.type, 'object');
      assert.ok(Array.isArray(schema.required));

      for (const section of template.sections) {
        const prop = schema.properties[section.id];
        assert.ok(prop, `${template.id} missing ${section.id}`);
        const slots = section.perDay ? dayCount : 1;
        assert.equal(prop.minItems, slots, `${template.id}/${section.id} minItems`);
        assert.equal(prop.maxItems, slots, `${template.id}/${section.id} maxItems`);
        if (section.kind === 'list') {
          assert.equal(prop.items.type, 'array');
          assert.equal(prop.items.items.type, 'string');
        } else {
          assert.equal(prop.items.type, 'string');
        }
      }

      assert.ok(schema.properties.quiz);
      assert.ok(schema.properties.declaration);
      assert.equal(schema.required.length, template.sections.length + 2);
      assert.deepEqual(schema.required, schema.propertyOrdering);
    }
  }
});

test('quiz can be omitted from the schema', () => {
  const template = TEMPLATES.ilaw;
  const schema = buildResponseSchema(template, 5, { quiz: false });
  assert.equal(schema.properties.quiz, undefined);
  assert.equal(schema.required.length, template.sections.length + 1);
});

test('quiz length follows the requested item count', () => {
  const template = TEMPLATES.ilaw;
  for (const quizLength of [5, 10, 20]) {
    const schema = buildResponseSchema(template, 5, { quizLength });
    assert.equal(schema.properties.quiz.minItems, quizLength);
    assert.equal(schema.properties.quiz.maxItems, quizLength);
    assert.match(schema.properties.quiz.description, new RegExp(`Exactly ${quizLength}`));
  }
  // An unsupported length falls back to the default instead of breaking the schema.
  const fallback = buildResponseSchema(template, 5, { quizLength: 7 });
  assert.equal(fallback.properties.quiz.minItems, 5);
  assert.equal(fallback.properties.quiz.maxItems, 5);
});

test('kit schema wording matches a daily lesson or a weekly plan', () => {
  const daily = buildKitSchema({ dayLabels: ['Day 1'], slides: true, worksheets: true });
  assert.match(daily.properties.slides.description, /lesson-summary/);
  assert.match(daily.properties.slides.description, /lesson-at-a-glance/);
  assert.doesNotMatch(daily.properties.slides.description, /week-summary|week-at-a-glance|per day/);

  const weekly = buildKitSchema({
    dayLabels: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    slides: true,
    worksheets: true,
  });
  assert.match(weekly.properties.slides.description, /week-summary/);
  assert.match(weekly.properties.slides.description, /per day/);
});
