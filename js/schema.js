/**
 * Builds the Gemini responseSchema from a template definition.
 * The schema is generated per template + day count so the model only
 * fills the exact fields the chosen format needs.
 */
import { worksheetCodesFor } from './templates.js';
import { SLIDE_LAYOUTS } from './ir.js';
import { illustrationIds } from './illustrations.js';
import { normalizeQuizLength } from './config.js';

export function buildResponseSchema(template, dayCount, { quiz = true, quizLength = 5 } = {}) {
  const properties = {};
  const ordering = [];

  for (const section of template.sections) {
    const slots = section.perDay ? dayCount : 1;
    if (section.kind === 'list') {
      properties[section.id] = {
        type: 'array',
        description: section.schemaDescription,
        minItems: slots,
        maxItems: slots,
        items: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          maxItems: 10,
        },
      };
    } else {
      properties[section.id] = {
        type: 'array',
        description: section.schemaDescription,
        minItems: slots,
        maxItems: slots,
        items: { type: 'string' },
      };
    }
    ordering.push(section.id);
  }

  if (quiz) {
    const quizItems = normalizeQuizLength(quizLength);
    properties.quiz = {
      type: 'array',
      description: `Exactly ${quizItems} multiple-choice formative quiz items, grade-appropriate, with 4 choices each.`,
      minItems: quizItems,
      maxItems: quizItems,
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          choices: { type: 'array', items: { type: 'string' }, minItems: 4, maxItems: 4 },
          answer: { type: 'string', description: 'The correct choice, verbatim.' },
          explanation: { type: 'string' },
        },
        required: ['question', 'choices', 'answer', 'explanation'],
        propertyOrdering: ['question', 'choices', 'answer', 'explanation'],
      },
    };
    ordering.push('quiz');
  }

  properties.declaration = {
    type: 'string',
    description: 'A short Declaration of AI Use paragraph, in the requested language.',
  };
  ordering.push('declaration');

  return {
    type: 'object',
    properties,
    required: ordering.slice(),
    propertyOrdering: ordering,
  };
}

/**
 * Schema for the companion materials call (slides + worksheets), generated
 * from the finished lesson plan. Kept separate from the plan call so a
 * truncated kit can never destroy the lesson plan.
 */
export function buildKitSchema({ dayLabels, slides = true, worksheets = true, quizLength = 5 } = {}) {
  const properties = {};
  const ordering = [];
  const scope = dayLabels.length > 1 ? 'week' : 'lesson';
  const overview = dayLabels.length > 1 ? 'week-at-a-glance' : 'lesson-at-a-glance';
  const dayArc =
    dayLabels.length > 1
      ? 'then a day-divider plus 1-2 key-idea slides per day'
      : 'then a day-divider plus 1-2 key-idea slides for the day';

  if (slides) {
    properties.slides = {
      type: 'array',
      // No minItems/maxItems here: Gemini rejects this schema with "too many
      // states" when the slides array bounds are unrolled into the grammar.
      // The target count lives in the description instead.
      description: `Engaging ${scope}-summary slide deck (about ${
        dayLabels.length + 4
      }-${dayLabels.length * 3 + 4} slides): an opening ${overview} slide, ${dayArc}, then a recap and a closing slide. Student-facing text is short; teacher scripts, guide questions and answer keys go in notes.`,
      items: {
        type: 'object',
        properties: {
          day: { type: 'string', enum: dayLabels.slice() },
          type: { type: 'string', enum: ['divider', 'content'] },
          layout: {
            type: 'string',
            enum: SLIDE_LAYOUTS.filter((layout) => layout !== 'auto'),
            description:
              'Visual layout: big-idea for one memorable statement, vocabulary for term: definition pairs, comparison for exactly two "Label: detail" bullets, recap for the closing summary, activity when a worksheet is shown, quote for a line worth pausing on, otherwise bullets-image or bullets.',
          },
          title: { type: 'string' },
          bullets: {
            type: 'array',
            description: 'Max 4-5 short, student-readable bullets (max 12 words each).',
            items: { type: 'string' },
            maxItems: 5,
          },
          notes: {
            type: 'string',
            description: 'Speaker notes: full teacher script, guide questions and answer keys.',
          },
          worksheetCode: {
            type: 'string',
            description: 'Worksheet code displayed on this slide (e.g., WS-1), or an empty string.',
          },
          image: {
            // No enum here: Gemini rejects empty strings as enum values, and
            // "no image" is expressed as an empty string. Ids are listed in
            // the description instead (also keeps the grammar smaller).
            type: 'string',
            description: `Built-in illustration id for this slide (${illustrationIds().join(
              ', '
            )}), or an empty string.`,
          },
        },
        required: ['day', 'type', 'layout', 'title', 'bullets', 'notes', 'worksheetCode', 'image'],
        propertyOrdering: [
          'day',
          'type',
          'layout',
          'title',
          'bullets',
          'notes',
          'worksheetCode',
          'image',
        ],
      },
    };
    ordering.push('slides');
  }

  if (worksheets) {
    const codes = worksheetCodesFor(dayLabels.length);
    // A 20-item quiz needs a weekly-check sheet with 20 items; the schema
    // shape is shared by every sheet, so raise the cap for all of them.
    const sheetMax = Math.max(12, normalizeQuizLength(quizLength));
    properties.worksheets = {
      type: 'array',
      description:
        'Photocopy-ready student activity sheets, one per activity day, matching the worksheet codes cited in the lesson plan, each with a complete answer key.',
      minItems: codes.length,
      maxItems: codes.length,
      items: {
        type: 'object',
        properties: {
          code: { type: 'string', enum: codes },
          title: { type: 'string' },
          directions: { type: 'string' },
          items: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: sheetMax },
          answerKey: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: sheetMax },
        },
        required: ['code', 'title', 'directions', 'items', 'answerKey'],
        propertyOrdering: ['code', 'title', 'directions', 'items', 'answerKey'],
      },
    };
    ordering.push('worksheets');
  }

  return {
    type: 'object',
    properties,
    required: ordering.slice(),
    propertyOrdering: ordering,
  };
}
