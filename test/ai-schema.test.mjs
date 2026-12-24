import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResponseSchema, buildKitSchema } from '../js/schema.js';
import { TEMPLATES, dayLabelsFor } from '../js/templates.js';
import { toStrictJsonSchema } from '../js/ai-schema.js';

const ALLOWED_TYPES = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null']);
const DROPPED_KEYWORDS = ['minItems', 'maxItems', 'propertyOrdering', 'nullable', 'title', 'default'];

function assertStrict(node, path = '$') {
  if (!node || typeof node !== 'object') return;
  if (node.type) assert.ok(ALLOWED_TYPES.has(node.type), `${path} has non-JSON-schema type ${node.type}`);
  for (const keyword of DROPPED_KEYWORDS) {
    assert.ok(!(keyword in node), `${path} kept unsupported keyword ${keyword}`);
  }
  if (node.type === 'object') {
    assert.equal(node.additionalProperties, false, `${path} must be closed`);
    const keys = Object.keys(node.properties || {});
    assert.deepEqual(node.required, keys, `${path} must require every property`);
    for (const [key, value] of Object.entries(node.properties || {})) {
      assertStrict(value, `${path}.${key}`);
    }
  }
  if (node.type === 'array') {
    assert.ok(node.items && typeof node.items === 'object', `${path} array needs items`);
    assertStrict(node.items, `${path}[]`);
  }
}

test('every plan schema converts to strict JSON Schema', () => {
  for (const template of Object.values(TEMPLATES)) {
    for (const schedule of template.schedules) {
      const dayLabels = dayLabelsFor(schedule);
      const schema = buildResponseSchema(template, dayLabels.length, { quiz: true, quizLength: 5 });
      const strict = toStrictJsonSchema(schema);
      assert.equal(strict.type, 'object');
      assertStrict(strict);
      assert.ok(strict.properties.declaration, `${template.id}/${schedule} missing declaration`);
    }
  }
});

test('quiz toggle and kit schema convert cleanly and keep enums/descriptions', () => {
  const template = TEMPLATES.ilaw;
  const plan = toStrictJsonSchema(
    buildResponseSchema(template, 5, { quiz: true, quizLength: 10 })
  );
  assert.equal(plan.properties.quiz.items.type, 'object');
  assert.deepEqual(plan.properties.quiz.items.required, [
    'question',
    'choices',
    'answer',
    'explanation',
  ]);
  assert.ok(plan.properties.quiz.description);

  const kit = toStrictJsonSchema(buildKitSchema({ dayLabels: dayLabelsFor('weekly'), slides: true, worksheets: true, quizLength: 20 }));
  assertStrict(kit);
  const layout = kit.properties.slides.items.properties.layout;
  assert.ok(Array.isArray(layout.enum) && layout.enum.length > 0);
  assert.ok(layout.description);
  assert.deepEqual(kit.properties.worksheets.items.properties.code.enum, [
    'WS-1',
    'WS-2',
    'WS-3',
    'WS-4',
  ]);

  const planOnly = toStrictJsonSchema(buildKitSchema({ dayLabels: dayLabelsFor('daily'), slides: false, worksheets: false }));
  assert.deepEqual(Object.keys(planOnly.properties), []);
});

test('conversion does not mutate its input and normalizes Gemini uppercase types', () => {
  const input = {
    type: 'OBJECT',
    properties: {
      name: { type: 'STRING', description: 'hi' },
      list: {
        type: 'ARRAY',
        minItems: 2,
        maxItems: 3,
        items: {
          type: 'OBJECT',
          properties: { n: { type: 'INTEGER' } },
          required: ['n'],
        },
      },
    },
    propertyOrdering: ['name', 'list'],
  };
  const snapshot = JSON.stringify(input);
  const out = toStrictJsonSchema(input);
  assert.equal(JSON.stringify(input), snapshot);
  assert.deepEqual(out, {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'hi' },
      list: {
        type: 'array',
        items: {
          type: 'object',
          properties: { n: { type: 'integer' } },
          required: ['n'],
          additionalProperties: false,
        },
      },
    },
    required: ['name', 'list'],
    additionalProperties: false,
  });
});
