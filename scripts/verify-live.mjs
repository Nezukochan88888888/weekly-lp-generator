/**
 * Live verification matrix against a real AI provider API.
 *
 * Runs a small set of representative generations (every template, both
 * schedules, English and Filipino, quiz lengths 5/10/20, slides-only,
 * worksheets-only and both), validates the normalized IR, and prints a
 * PASS/WARN/FAIL line per case.
 *
 * Usage:
 *   GEMINI_API_KEY=... node scripts/verify-live.mjs            # quick matrix
 *   GEMINI_API_KEY=... node scripts/verify-live.mjs dlp-daily-filipino
 *   GROQ_API_KEY=... node scripts/verify-live.mjs --provider=groq ilaw-weekly-full
 *   OPENROUTER_API_KEY=... node scripts/verify-live.mjs --provider=openrouter
 *
 * Keys are read from the environment and never printed. Non-Gemini providers
 * skip the Gemini-only image smoke case (FLUX-free still works).
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CONFIG } from '../js/config.js';
import { getTemplate, dayLabelsFor } from '../js/templates.js';
import { buildResponseSchema, buildKitSchema } from '../js/schema.js';
import { buildPrompt, buildKitPrompt } from '../js/prompt.js';
import { createAIProvider, providerPreset } from '../js/ai.js';
import { normalizeAI, normalizeKit, validateIR, worksheetSyncIssues } from '../js/ir.js';
import { generateSlideImages, geminiImageProvider, hfSpaceImageProvider } from '../js/imagegen.js';

export const CASES = [
  {
    id: 'ilaw-weekly-full',
    template: 'ilaw',
    schedule: 'weekly',
    grade: '4',
    subject: 'Araling Panlipunan',
    language: 'English',
    topic: 'Relatibong Lokasyon ng Pilipinas',
    competency:
      'AP4AAB-Ic-2: Natutukoy ang relatibong lokasyon ng Pilipinas kaugnay ng mga karatig na bansa at katawan ng tubig gamit ang mapa.',
    quiz: 5,
    slides: true,
    worksheets: true,
  },
  {
    id: 'dll-weekly-plan',
    template: 'dll',
    schedule: 'weekly',
    grade: '8',
    subject: 'Science',
    language: 'English',
    topic: "Newton's Laws of Motion",
    competency: 'S8FE-Ia-15: Investigate the relationship between force and motion.',
    quiz: 0,
  },
  {
    id: 'dlp-daily-filipino',
    template: 'dlp',
    schedule: 'daily',
    grade: '6',
    subject: 'Filipino',
    language: 'Filipino',
    topic: 'Pang-abay na Pamanahon',
    competency: 'F6WG-Ia-d-1: Nagagamit ang pang-abay sa paglalahad ng kilos.',
    quiz: 5,
  },
  {
    id: '4as-daily-slides10',
    template: '4as',
    schedule: 'daily',
    grade: '10',
    subject: 'Science',
    language: 'English',
    topic: 'Protein Synthesis',
    competency: 'S10LT-IIIe-35: Explain how protein is made using information from DNA.',
    quiz: 10,
    slides: true,
  },
  {
    id: 'ilaw-daily-ws20',
    template: 'ilaw',
    schedule: 'daily',
    grade: '5',
    subject: 'Mathematics',
    language: 'English',
    topic: 'Understanding Fractions',
    competency: 'M5NS-Ia-80: Visualizes and represents fractions.',
    quiz: 20,
    worksheets: true,
  },
  {
    id: 'ilaw-daily-kinder-gemini-image',
    template: 'ilaw',
    schedule: 'daily',
    grade: 'K',
    subject: 'Kindergarten',
    language: 'Filipino',
    topic: 'Mga Kulay sa Paligid',
    competency: 'Nakikilala ang mga pangunahing kulay sa paligid.',
    context: '20 kindergarten learners, circle time, crayons and recycled materials only',
    quiz: 0,
    slides: true,
    worksheets: true,
    images: 'gemini',
  },
  {
    id: '4as-daily-shs11-flux-image',
    template: '4as',
    schedule: 'daily',
    grade: '11',
    subject: 'Science',
    trackStrand: 'STEM',
    language: 'English',
    topic: 'Cellular Respiration',
    competency: 'Explain the major features and steps of cellular respiration.',
    context: '40 senior high school learners, lecture with limited lab equipment',
    quiz: 5,
    slides: true,
    worksheets: true,
    images: 'free',
  },
];

function metaFor(testCase) {
  const grade = String(testCase.grade);
  return {
    template: testCase.template,
    templateName: getTemplate(testCase.template).name,
    schedule: testCase.schedule,
    gradeLevel: grade,
    gradeLabel: grade === 'K' ? 'Kindergarten' : `Grade ${grade}`,
    trackStrand: testCase.trackStrand || '',
    subject: testCase.subject || 'Araling Panlipunan',
    language: testCase.language || 'English',
    quarter: '1',
    week: testCase.schedule === 'weekly' ? 'Week 3' : 'Week 1',
    dateRange: '',
    schoolYear: '2026-2027',
    region: 'Region VII',
    division: 'Cebu Province',
    school: 'Mabolo Elementary School',
    teacher: 'Test Teacher',
    teacherPosition: 'Teacher I',
    section: 'Sampaguita',
    checkedBy: '',
    checkedByPosition: 'Master Teacher I',
    notedBy: '',
    notedByPosition: 'School Principal',
    topic: testCase.topic,
    competency: testCase.competency,
    context:
      testCase.context ||
      '45 learners, no projector, chalk-and-board only, mixed reading levels',
    subtopics: '',
    bow: '',
  };
}

function seconds(start) {
  return `${Math.round((Date.now() - start) / 1000)}s`;
}

async function runCase(client, testCase, { skipImages = false } = {}) {
  const template = getTemplate(testCase.template);
  const dayLabels = dayLabelsFor(testCase.schedule);
  const meta = metaFor(testCase);
  const quiz = testCase.quiz || 0;
  const result = { id: testCase.id, notes: [], issues: [], warnings: [] };
  const started = Date.now();

  const schema = buildResponseSchema(template, dayLabels.length, { quiz: quiz > 0, quizLength: quiz });
  const { system, prompt } = buildPrompt({
    meta,
    template,
    dayLabels,
    quiz: quiz > 0,
    quizLength: quiz,
    slides: Boolean(testCase.slides),
    worksheets: Boolean(testCase.worksheets),
  });
  const planStarted = Date.now();
  const planJson = await client.generateJson({ system, prompt, schema });
  result.planSeconds = seconds(planStarted);

  const ir = normalizeAI(planJson, meta, template, dayLabels);
  result.quizItems = ir.quiz.items.length;
  result.issues.push(
    ...validateIR(ir, null, { dayLabels, quizLength: quiz }).map((issue) => issue.code)
  );

  if (testCase.slides || testCase.worksheets) {
    const kitStarted = Date.now();
    const kitSchema = buildKitSchema({
      dayLabels,
      slides: Boolean(testCase.slides),
      worksheets: Boolean(testCase.worksheets),
      quizLength: quiz,
    });
    const kitPrompt = buildKitPrompt({
      plan: ir,
      slides: Boolean(testCase.slides),
      worksheets: Boolean(testCase.worksheets),
    });
    const kitJson = await client.generateJson({
      system: kitPrompt.system,
      prompt: kitPrompt.prompt,
      schema: kitSchema,
    });
    const { slides, worksheets } = normalizeKit(kitJson, ir);
    result.kitSeconds = seconds(kitStarted);
    result.slides = slides.length;
    result.worksheets = worksheets.length;
    result.issues.push(...worksheetSyncIssues(ir, worksheets));
    result.issues.push(
      ...validateIR(ir, { slides, worksheets }, {
        dayLabels,
        worksheetCodes: testCase.worksheets ? worksheets.map((sheet) => sheet.code) : [],
        quizLength: quiz,
      }).map((issue) => issue.code)
    );

    if (testCase.images && slides.length && !skipImages) {
      const geminiImages = client.kind === 'gemini';
      if (testCase.images === 'gemini' && !geminiImages) {
        result.warnings.push(`image gemini: skipped on ${client.label} (needs Google Gemini)`);
      } else {
        const imageStarted = Date.now();
        const providers =
          testCase.images === 'gemini'
            ? [geminiImageProvider(client)]
            : testCase.images === 'free'
              ? [hfSpaceImageProvider()]
              : geminiImages
                ? [geminiImageProvider(client), hfSpaceImageProvider()]
                : [hfSpaceImageProvider()];
        const sample = slides.slice(0, 1);
        let imageError = '';
        let illustrated = 0;
        try {
          const withImages = await generateSlideImages({ providers, plan: ir, slides: sample });
          illustrated = withImages.filter((slide) => String(slide?.image || '').startsWith('data:')).length;
        } catch (error) {
          imageError = error?.message || String(error);
        }
        result.imageMode = testCase.images;
        result.imageSeconds = seconds(imageStarted);
        result.imagesIllustrated = illustrated;
        if (!illustrated) {
          const message = `image ${testCase.images}: no illustration returned${imageError ? ` (${imageError})` : ''}`;
          // The free HF Space is shared community compute; report it as a
          // warning rather than failing the core matrix when it is asleep.
          if (testCase.images === 'free') result.warnings.push(message);
          else result.issues.push(message);
        }
      }
    }
  }

  result.seconds = seconds(started);
  return result;
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const flags = new Set(rawArgs.filter((arg) => arg.startsWith('--')));
  const only = rawArgs.filter((arg) => !arg.startsWith('--'));
  const providerFlag = rawArgs.find((arg) => arg.startsWith('--provider='));
  const providerId = (providerFlag ? providerFlag.slice('--provider='.length) : process.env.VERIFY_PROVIDER || 'gemini').trim();
  const preset = providerPreset(providerId);
  const keyEnv = {
    gemini: 'GEMINI_API_KEY',
    openrouter: 'OPENROUTER_API_KEY',
    groq: 'GROQ_API_KEY',
    xai: 'XAI_API_KEY',
  }[preset.id];
  const modelEnv = {
    gemini: 'GEMINI_MODEL',
    openrouter: 'OPENROUTER_MODEL',
    groq: 'GROQ_MODEL',
    xai: 'XAI_MODEL',
  }[preset.id];
  const apiKey = String(process.env[keyEnv] || '').trim();
  if (!apiKey) {
    console.error(`${keyEnv} is not set. Export a key and run again.`);
    process.exit(2);
  }
  const cases = only.length ? CASES.filter((testCase) => only.includes(testCase.id)) : CASES;
  if (!cases.length) {
    console.error(`No matching case. Available: ${CASES.map((testCase) => testCase.id).join(', ')}`);
    process.exit(2);
  }

  const client = createAIProvider({
    config: CONFIG,
    providerId: preset.id,
    apiKey,
    model: process.env[modelEnv] || process.env.VERIFY_MODEL || '',
  });
  // The biggest weekly generations can exceed the app's default timeout;
  // VERIFY_TIMEOUT_MS lets a check wait longer.
  if (process.env.VERIFY_TIMEOUT_MS) {
    client.requestTimeoutMs = Number(process.env.VERIFY_TIMEOUT_MS);
  }

  console.log(`Live ${preset.label} verification`);
  const failures = [];
  let index = 0;
  for (const testCase of cases) {
    index += 1;
    process.stdout.write(`[${index}/${cases.length}] ${testCase.id} ... `);
    try {
      const result = await runCase(client, testCase, { skipImages: flags.has('--no-images') });
      const clean = result.issues.length === 0;
      if (!clean) failures.push(result);
      const parts = [
        `plan ${result.planSeconds}`,
        quizFormat(result.quizItems),
        result.kitSeconds ? `kit ${result.kitSeconds}` : '',
        result.slides != null ? `${result.slides} slides` : '',
        result.worksheets != null ? `${result.worksheets} worksheets` : '',
        result.imageMode
          ? `image ${result.imageMode} ${result.imagesIllustrated ? 'ok' : 'missing'} ${result.imageSeconds}`
          : '',
        clean ? '' : `issues: ${[...new Set(result.issues)].join(', ')}`,
        result.warnings.length ? `warnings: ${[...new Set(result.warnings)].join(', ')}` : '',
      ].filter(Boolean);
      const status = !clean ? 'WARN' : result.warnings.length ? 'WARN (optional)' : 'PASS';
      console.log(`${status} (${parts.join(', ')})`);
    } catch (error) {
      failures.push({ id: testCase.id, notes: [error.message] });
      console.log(`FAIL (${error.message})`);
    }
  }

  console.log(`\nModel: ${client.model || '(not resolved)'}`);
  if (failures.length) {
    console.log(`${failures.length} case(s) need attention:`);
    for (const failure of failures) {
      console.log(`- ${failure.id}: ${[...new Set(failure.issues || [])].join(', ') || failure.notes.join('; ')}`);
    }
    process.exitCode = 1;
  } else {
    console.log('All cases passed.');
  }
}

function quizFormat(count) {
  return count ? `${count} quiz items` : 'no quiz';
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  await main();
}
