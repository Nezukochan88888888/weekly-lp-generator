#!/usr/bin/env node
/**
 * Live generator quality scorecard against the real Gemini API.
 *
 * Usage:
 *   $env:GEMINI_API_KEY='...'
 *   node scripts/qa/eval-generator.mjs            # plan phase only
 *   node scripts/qa/eval-generator.mjs --kit      # plan + slides/worksheets
 *
 * Runs a small template/schedule/language matrix, validates every output with
 * the same semantic checks the app uses, and writes a JSON scorecard to the
 * temp folder so prompt changes can be compared before/after.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG } from '../../js/config.js';
import { createAIProvider } from '../../js/ai.js';
import { getTemplate, dayLabelsFor, worksheetCodesFor } from '../../js/templates.js';
import { buildPrompt, buildKitPrompt } from '../../js/prompt.js';
import { buildResponseSchema, buildKitSchema } from '../../js/schema.js';
import { normalizeAI, normalizeKit, validateIR, worksheetSyncIssues } from '../../js/ir.js';

const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error('GEMINI_API_KEY is not set. Export a key to run the live scorecard.');
  process.exit(1);
}
const withKit = process.argv.includes('--kit');

const cases = [
  { id: 'ilaw-weekly-g7-science', template: 'ilaw', schedule: 'weekly', grade: '7', subject: 'Science', language: 'English', topic: 'Photosynthesis', competency: 'Explain the process of photosynthesis' },
  { id: 'dll-weekly-g10-filipino', template: 'dll', schedule: 'weekly', grade: '10', subject: 'Filipino', language: 'Filipino', topic: 'Sanaysay', competency: 'Nasusuri ang mga elemento ng sanaysay' },
  { id: 'dlp-daily-g8-math', template: 'dlp', schedule: 'daily', grade: '8', subject: 'Mathematics', language: 'English', topic: 'Factoring Polynomials', competency: 'Factor different types of polynomials' },
  { id: '4as-daily-g4-ap', template: '4as', schedule: 'daily', grade: '4', subject: 'Araling Panlipunan', language: 'Filipino', topic: 'Relatibong Lokasyon ng Pilipinas', competency: 'Natutukoy ang relatibong lokasyon ng Pilipinas' },
];

function metaFor(c) {
  return {
    template: c.template,
    schedule: c.schedule,
    gradeLevel: c.grade,
    gradeLabel: c.grade === 'K' ? 'Kindergarten' : `Grade ${c.grade}`,
    subject: c.subject,
    language: c.language,
    quarter: 'Quarter 1',
    week: 'Week 1',
    schoolYear: '2026-2027',
    topic: c.topic,
    subtopics: '',
    competency: c.competency,
    bow: '',
    context: '40 learners, chalk-and-board only',
    region: '',
    division: '',
    school: '',
    teacher: '',
    section: '',
    trackStrand: '',
  };
}

const provider = createAIProvider({ config: CONFIG, apiKey: key });
const scorecard = [];

for (const c of cases) {
  const meta = metaFor(c);
  const template = getTemplate(c.template);
  const dayLabels = dayLabelsFor(c.schedule);
  const started = Date.now();
  const result = { case: c.id, ok: false, issues: [], kitIssues: [], sync: [] };
  try {
    const { system, prompt } = buildPrompt({
      meta,
      template,
      dayLabels,
      quiz: true,
      slides: withKit,
      worksheets: withKit,
    });
    const aiJson = await provider.generateJson({
      system,
      prompt,
      schema: buildResponseSchema(template, dayLabels.length, { quiz: true }),
    });
    const plan = normalizeAI(aiJson, meta, template, dayLabels);
    result.issues = validateIR(plan, null, { dayLabels });

    if (withKit) {
      const kitPrompt = buildKitPrompt({ plan, slides: true, worksheets: true });
      const kitJson = await provider.generateJson({
        system: kitPrompt.system,
        prompt: kitPrompt.prompt,
        schema: buildKitSchema({ dayLabels, slides: true, worksheets: true }),
      });
      const kit = normalizeKit(kitJson, plan);
      result.kitIssues = validateIR(plan, kit, {
        dayLabels,
        worksheetCodes: worksheetCodesFor(dayLabels.length),
      });
      result.sync = worksheetSyncIssues(plan, kit.worksheets);
    }
    result.ok = !result.issues.length && !result.kitIssues.length && !result.sync.length;
  } catch (error) {
    result.error = error.message;
  }
  result.seconds = Math.round((Date.now() - started) / 1000);
  result.model = provider.model || '';
  scorecard.push(result);
  console.log(`${result.ok ? 'PASS' : 'FAIL'} ${result.case} (${result.seconds}s) ${result.error || ''}`);
  for (const issue of [...result.issues, ...result.kitIssues]) {
    console.log(`   - ${issue.code}: ${issue.message}`);
  }
}

const outPath = join(process.env.TEMP || '.', `generator-scorecard-${Date.now()}.json`);
writeFileSync(outPath, JSON.stringify(scorecard, null, 2));
const passed = scorecard.filter((r) => r.ok).length;
console.log(`\n${passed}/${scorecard.length} cases passed. Scorecard: ${outPath}`);
process.exit(passed === scorecard.length ? 0 : 1);
