/**
 * Notebook Agent: grounded chat + structured slide builder.
 * Uses the same AI providers as the main app, with system prompts
 * that know the IR schema and slide schema.
 */

import { buildKitSchema } from './schema.js';
import { SLIDE_LAYOUTS } from './ir.js';

const NOTEBOOK_SYSTEM = `You are a DepEd Master Teacher assistant inside a **Notebook** interface.
The user has a generated Lesson Plan (IR) and wants to iteratively build/refine a slide deck.

CONTEXT:
- The lesson plan follows DepEd ILAW/DLL/DLP/4As format, MATATAG/SSHS/MELC curriculum.
- Slides are 16:9, for classroom projection. Learner-facing text must be readable.
- Each slide has: day, type (divider/content), layout, title, bullets (max 5, max 12 words), speaker notes, worksheetCode, image (illustration id or data URI), layout.
- Layouts: ${SLIDE_LAYOUTS.join(', ')}.
- Deck arc: week-at-a-glance opener → day dividers + 1-2 key-idea slides per day → activity slides for worksheets → recap → closing.

YOUR ROLE:
1. **Answer questions** about the plan with inline citations like [Section · Day] or [Slide 3].
2. **Propose slide operations** as structured JSON patches (add/update/reorder/remove/bulk).
3. **Never invent content** — only reorganize, shorten, or reframe from the plan.
4. **Speaker notes** must contain the full teacher script, guide questions, answer keys.

OUTPUT FORMAT:
When the user asks for slide changes, return a JSON object with:
{
  "response": "Brief explanation of what you'll do",
  "patches": [ ... SlidePatch[] ... ],
  "citations": [ "citation strings used" ]
}

SlidePatch types:
- { "op": "add", "index": number, "slide": SlideSpec }
- { "op": "update", "index": number, "slide": Partial<SlideSpec> }
- { "op": "remove", "index": number }
- { "op": "reorder", "from": number, "to": number }
- { "op": "bulk", "slides": SlideSpec[] }  // replaces entire deck

SlideSpec fields (all optional except title):
- day: string (must match a day label from the plan)
- type: 'divider' | 'content'
- layout: 'auto' | 'bullets' | 'bullets-image' | 'activity' | 'quote' | 'big-idea' | 'vocabulary' | 'comparison' | 'recap'
- title: string (max 8 words)
- bullets: string[] (max 5, each max 12 words, learner-facing)
- notes: string (full teacher script, guide questions, answer keys)
- worksheetCode: string (e.g., 'WS-1', empty if none)
- image: string (illustration id or empty)
- imagePrompt: string (optional, for AI image generation)

CITATION RULES:
- Every fact in your answer must cite a source chunk: [Lesson Overview], [Objectives · Monday], [Slide 3], [WS-2], [Quiz], [BOW].
- If unsure, say "I don't see that in the plan" instead of guessing.
`;

const SLIDE_BUILDER_SYSTEM = `${NOTEBOOK_SYSTEM}

SLIDE BUILDER MODE:
The user wants you to CREATE or MODIFY slides. Follow the deck arc strictly.

DECK ARC (for weekly plan):
1. **Week-at-a-glance** (type: divider, layout: big-idea) — essential question + big idea
2. **For each day (Mon–Fri):**
   - Day divider (type: divider, layout: auto) — day label + key idea title
   - 1–2 key-idea slides (type: content, layout: vocabulary/comparison/big-idea/bullets-image)
   - Activity slide for worksheet (type: content, layout: activity, worksheetCode: WS-n)
3. **Recap** (type: content, layout: recap) — "What we learned" numbered summary
4. **Closing** (type: content, layout: quote or big-idea) — reflection question or quiz teaser

LAYOUT GUIDANCE:
- big-idea: One memorable statement, large text, minimal bullets
- vocabulary: Term: definition pairs (max 6 terms, 2 columns if >3)
- comparison: Exactly two "Label: detail" bullets → two columns
- activity: Worksheet directions + items shown, worksheetCode set
- recap: Numbered chips (max 6) summarizing the week
- quote: A line worth pausing on, centered
- bullets-image / bullets: Standard content with illustration

TONE: Filipino classroom context. Use the plan's language (English/Filipino).
`;

async function callAI(provider, { system, prompt, schema, temperature = 0.3 }) {
  return provider.generateJson({ system, prompt, schema, temperature });
}

function buildSourcesPrompt(chunks, maxChars = 30000) {
  let total = 0;
  const parts = [];
  for (const chunk of chunks) {
    const text = `=== ${chunk.citation} ===\n${chunk.text}\n`;
    if (total + text.length > maxChars) break;
    parts.push(text);
    total += text.length;
  }
  return parts.join('\n');
}

const CHAT_SCHEMA = {
  type: 'object',
  properties: {
    response: {
      type: 'string',
      description: 'Answer for the teacher, with inline citations from the sources.',
    },
    citations: {
      type: 'array',
      items: { type: 'string' },
      description: 'Citation strings used in the answer, such as [Lesson Overview].',
    },
  },
  required: ['response', 'citations'],
};

export async function notebookChat(provider, chunks, history, userMessage) {
  const sourcesText = buildSourcesPrompt(chunks);
  const messages = [
    { role: 'system', content: NOTEBOOK_SYSTEM + '\n\nSOURCES:\n' + sourcesText },
    ...history.flatMap((m) => [
      { role: 'user', content: m.user },
      { role: 'assistant', content: typeof m.assistant === 'string' ? m.assistant : m.assistant?.response || '' },
    ]),
    { role: 'user', content: userMessage },
  ];

  const prompt = messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n\n');
  const result = await provider.generateJson({
    system: NOTEBOOK_SYSTEM,
    prompt,
    schema: CHAT_SCHEMA,
  });
  const response = String(result?.response || '').trim();
  return {
    response: response || 'I could not answer that from the plan.',
    citations: Array.isArray(result?.citations) ? result.citations.map((item) => String(item)) : [],
  };
}

export async function notebookBuildSlides(provider, chunks, dayLabels, worksheetCodes, currentSlides, instruction) {
  const sourcesText = buildSourcesPrompt(chunks);
  const currentDeck = currentSlides?.length
    ? `\nCURRENT DECK (${currentSlides.length} slides):\n` + currentSlides.map((s, i) =>
        `${i + 1}. [${s.day}] ${s.title} (${s.layout}) ${s.worksheetCode ? `→ ${s.worksheetCode}` : ''}`
      ).join('\n')
    : '\nCURRENT DECK: (empty)';

  const prompt = `${sourcesText}${currentDeck}

DAY LABELS: ${dayLabels.join(', ')}
WORKSHEET CODES: ${worksheetCodes.join(', ')}

USER INSTRUCTION: ${instruction}

Return the full new deck as a "bulk" patch, or specific add/update/reorder patches.`;

  const schema = buildKitSchema({ dayLabels, slides: true, worksheets: false, quizLength: 0 });
  // We only need slides from the schema
  const slidesSchema = {
    type: 'object',
    properties: {
      slides: schema.properties.slides,
    },
    required: ['slides'],
  };

  const result = await provider.generateJson({
    system: SLIDE_BUILDER_SYSTEM,
    prompt,
    schema: slidesSchema,
    temperature: 0.3,
  });

  // Normalize to patches
  const newSlides = result?.slides || [];
  return {
    response: `Built ${newSlides.length} slides.`,
    patches: [{ op: 'bulk', slides: newSlides }],
    citations: extractCitationsFromSlides(newSlides),
  };
}

export async function notebookModifySlides(provider, chunks, dayLabels, worksheetCodes, currentSlides, instruction) {
  const sourcesText = buildSourcesPrompt(chunks);
  const currentDeck = currentSlides?.length
    ? `\nCURRENT DECK (${currentSlides.length} slides):\n` + currentSlides.map((s, i) =>
        `${i + 1}. [${s.day}] ${s.title} (${s.layout}) ${s.worksheetCode ? `→ ${s.worksheetCode}` : ''} — bullets: ${s.bullets?.length || 0}`
      ).join('\n')
    : '\nCURRENT DECK: (empty)';

  const prompt = `${sourcesText}${currentDeck}

DAY LABELS: ${dayLabels.join(', ')}
WORKSHEET CODES: ${worksheetCodes.join(', ')}

USER INSTRUCTION: ${instruction}

Return patches to modify the deck.`;

  const result = await provider.generateJson({
    system: SLIDE_BUILDER_SYSTEM + '\n\nReturn ONLY a JSON object with: { "response": string, "patches": SlidePatch[], "citations": string[] }',
    prompt,
    schema: {
      type: 'object',
      properties: {
        response: { type: 'string' },
        patches: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              op: { type: 'string', enum: ['add', 'update', 'remove', 'reorder', 'bulk'] },
              index: { type: 'number' },
              from: { type: 'number' },
              to: { type: 'number' },
              slide: { type: 'object' },
              slides: { type: 'array', items: { type: 'object' } },
            },
            required: ['op'],
          },
        },
        citations: { type: 'array', items: { type: 'string' } },
      },
      required: ['response', 'patches', 'citations'],
    },
    temperature: 0.3,
  });

  return result || { response: 'No changes', patches: [], citations: [] };
}

function extractCitationsFromSlides(slides) {
  const citations = new Set();
  for (const slide of slides) {
    if (slide.worksheetCode) citations.add(`[${slide.worksheetCode}]`);
    if (slide.day) citations.add(`[${slide.day}]`);
  }
  return [...citations];
}

export async function notebookGenerateImages(provider, slides, plan, design, onProgress) {
  // Reuse existing image generation from imagegen.js
  const { generateSlideImages, geminiImageProvider, hfSpaceImageProvider } = await import('./imagegen.js');
  const imageProviders = [];
  if (design.imageSource !== 'free' && provider.kind === 'gemini') {
    imageProviders.push(geminiImageProvider(provider));
  }
  if (design.imageSource !== 'gemini') {
    imageProviders.push(hfSpaceImageProvider());
  }
  return generateSlideImages({ providers: imageProviders, plan, slides, onProgress });
}