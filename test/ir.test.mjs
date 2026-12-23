import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMOS } from '../js/demo.js';
import { getTemplate, dayLabelsFor, TEMPLATES } from '../js/templates.js';
import { blankIR, normalizeAI, hasContent, validateIR } from '../js/ir.js';

for (const [key, demo] of Object.entries(DEMOS)) {
  test(`demo "${key}" normalizes into a complete IR`, () => {
    const template = getTemplate(demo.template);
    const dayLabels = dayLabelsFor(demo.schedule);
    const ir = normalizeAI(demo.ai, demo.meta, template, dayLabels);

    assert.equal(ir.sections.length, template.sections.length);
    for (const section of ir.sections) {
      const def = template.sections.find((s) => s.id === section.id);
      assert.equal(section.values.length, def.perDay ? dayLabels.length : 1, section.id);
    }
    assert.equal(ir.quiz.items.length, 5);
    assert.ok(ir.declaration.length > 20);
    assert.equal(ir.days.length, dayLabels.length);
    assert.ok(hasContent(ir));
  });
}

test('normalizeAI pads missing fields and coerces loose values', () => {
  const template = getTemplate('ilaw');
  const dayLabels = dayLabelsFor('weekly');
  const ir = normalizeAI(
    { objectives: 'Only one string', sessionTopic: ['Mon topic'], quiz: [] },
    { template: 'ilaw' },
    template,
    dayLabels
  );
  const objectives = ir.sections.find((s) => s.id === 'objectives');
  assert.equal(objectives.values.length, 5);
  assert.deepEqual(objectives.values[0], ['Only one string']);
  assert.deepEqual(objectives.values[4], []);

  const topics = ir.sections.find((s) => s.id === 'sessionTopic');
  assert.equal(topics.values[0], 'Mon topic');
  assert.equal(topics.values[1], ''); // missing days stay empty, never duplicated
  assert.equal(ir.quiz.items.length, 0);
});

test('blankIR is empty but structurally complete', () => {
  for (const template of Object.values(TEMPLATES)) {
    const dayLabels = dayLabelsFor(template.schedules[0]);
    const ir = blankIR({ template: template.id }, template, dayLabels);
    assert.equal(ir.sections.length, template.sections.length);
    assert.equal(hasContent(ir), false);
    assert.ok(ir.declaration === '');
  }
});

test('validateIR reports a quiz count mismatch only when a length was requested', () => {
  const ir = {
    sections: [],
    quiz: {
      items: [{ question: 'Q', choices: ['A', 'B'], answer: 'A', explanation: 'e' }],
    },
  };
  assert.equal(validateIR(ir, null).some((issue) => issue.code === 'quiz-count'), false);
  const short = validateIR(ir, null, { quizLength: 5 });
  assert.deepEqual(short.map((issue) => issue.code), ['quiz-count']);
  assert.match(short[0].message, /1 item\(s\) but 5 were requested/);
  // An unsupported length normalizes to the default instead of crashing.
  assert.equal(validateIR(ir, null, { quizLength: 7 }).some((issue) => issue.code === 'quiz-count'), true);
});
