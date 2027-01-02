import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKitPrompt,
  buildPrompt,
  curriculumSource,
  gradeBand,
  subjectGuidance,
  weeklySubjectGuidance,
} from '../js/prompt.js';
import { getTemplate, dayLabelsFor } from '../js/templates.js';

const meta = {
  template: 'ilaw',
  templateName: 'ILAW',
  schedule: 'weekly',
  gradeLevel: '4',
  gradeLabel: 'Grade 4',
  subject: 'Araling Panlipunan',
  language: 'English',
  quarter: '1',
  week: 'Week 3',
  subtopics: 'Mon: location\nTue: neighbors',
  competency: 'AP4AAB-Ic-2',
  context: '45 learners, no projector',
  region: 'Region VII',
  school: 'Mabolo ES',
};

test('prompt includes all day labels and the teacher inputs', () => {
  const template = getTemplate('ilaw');
  const { system, prompt } = buildPrompt({ meta, template, dayLabels: dayLabelsFor('weekly') });
  assert.match(system, /MATATAG/);
  assert.match(prompt, /Monday, Tuesday, Wednesday, Thursday, Friday/);
  assert.match(prompt, /AP4AAB-Ic-2/);
  assert.match(prompt, /45 learners/);
  assert.match(prompt, /Mon: location/);
  for (const section of template.sections) {
    assert.ok(prompt.includes(section.label), `missing section ${section.id}`);
  }
});

test('filipino output switches the language rule', () => {
  const template = getTemplate('4as');
  const { system } = buildPrompt({
    meta: { ...meta, schedule: 'daily', language: 'Filipino' },
    template,
    dayLabels: dayLabelsFor('daily'),
  });
  assert.match(system, /Filipino/);
});

test('grade bands cover Kinder to SHS', () => {
  assert.equal(gradeBand('K'), 'K');
  assert.equal(gradeBand('1'), '1-3');
  assert.equal(gradeBand('6'), '4-6');
  assert.equal(gradeBand('10'), '7-10');
  assert.equal(gradeBand('12'), '11-12');
});

test('each grade level cites its own curriculum guide', () => {
  assert.match(curriculumSource('K'), /MATATAG Kindergarten/);
  assert.match(curriculumSource('7'), /MATATAG Curriculum Guide for Grade 7/);
  assert.match(curriculumSource('11'), /Strengthened/);
  assert.match(curriculumSource('11'), /DepEd Order No\. 017, s\. 2026/);
  assert.match(curriculumSource('11'), /Grade 11 only/);
  assert.match(curriculumSource('11'), /160 instructional hours/);
  assert.match(curriculumSource('12'), /MELCs/);

  const template = getTemplate('ilaw');
  const base = { ...meta, schedule: 'daily' };
  const g11 = buildPrompt({
    meta: { ...base, gradeLevel: '11', gradeLabel: 'Grade 11' },
    template,
    dayLabels: dayLabelsFor('daily'),
  }).system;
  const g12 = buildPrompt({
    meta: { ...base, gradeLevel: '12', gradeLabel: 'Grade 12' },
    template,
    dayLabels: dayLabelsFor('daily'),
  }).system;
  assert.match(g11, /DepEd Order No\. 017, s\. 2026/);
  assert.match(g11, /offered in Grade 11 only/);
  assert.match(g12, /2016 K to 12 Curriculum Guide and the Most Essential/);
  assert.doesNotMatch(g12, /The learners are in senior high school \(SSHS\)/);
});

test('subject focus covers Grade 11 core subjects and stays off other grades', () => {
  for (const subject of ['Effective Communication', 'Mabisang Komunikasyon']) {
    const guidance = subjectGuidance(subject, '11');
    assert.match(guidance, /Effective Communication and Mabisang Komunikasyon/);
    assert.match(guidance, /160 hours/);
    assert.match(guidance, /80 hours for English and 80 hours for Filipino/);
  }
  assert.match(subjectGuidance('Oral Communication', '11'), /listening and speaking/);
  assert.doesNotMatch(subjectGuidance('Oral Communication', '11'), /80 hours for English/);
  assert.match(subjectGuidance('General Mathematics', '11'), /mathematics/);
  assert.match(subjectGuidance('General Science', '11'), /science/);
  assert.match(subjectGuidance('Life and Career Skills', '11'), /career/);
  assert.match(
    subjectGuidance('Pag-aaral ng Kasaysayan at Lipunang Pilipino', '11'),
    /history/
  );
  assert.equal(subjectGuidance('General Mathematics', '10'), '');
  assert.equal(subjectGuidance('Science', '11'), '');
});

test('weekly plan for Grade 11 core subjects gets subject-specific rules', () => {
  const template = getTemplate('dll');
  const base = {
    ...meta,
    schedule: 'weekly',
    gradeLevel: '11',
    gradeLabel: 'Grade 11',
    subject: 'Effective Communication',
  };
  const weekly = buildPrompt({ meta: base, template, dayLabels: dayLabelsFor('weekly') }).system;
  assert.match(weekly, /WEEKLY PLAN RULES FOR GRADE 11 EFFECTIVE COMMUNICATION AND MABISANG KOMUNIKASYON/);
  assert.match(weekly, /English strand/);
  assert.match(weekly, /Filipino strand/);
  assert.match(weekly, /single BOW competency/);
  assert.match(weekly, /performance task/);
  assert.match(weekly, /rubric/);
  assert.match(weekly, /sentence frames/);
  // Each of the six Grade 11 core subjects gets its own weekly rules.
  const cases = [
    ['Mabisang Komunikasyon', 'WEEKLY PLAN RULES FOR GRADE 11 EFFECTIVE COMMUNICATION AND MABISANG KOMUNIKASYON'],
    ['General Mathematics', 'WEEKLY PLAN RULES FOR GRADE 11 GENERAL MATHEMATICS'],
    ['General Science', 'WEEKLY PLAN RULES FOR GRADE 11 GENERAL SCIENCE'],
    ['Life and Career Skills', 'WEEKLY PLAN RULES FOR GRADE 11 LIFE AND CAREER SKILLS'],
    ['Pag-aaral ng Kasaysayan at Lipunang Pilipino', 'WEEKLY PLAN RULES FOR GRADE 11 PAG-AARAL NG KASAYSAYAN AT LIPUNANG PILIPINO'],
  ];
  for (const [subject, heading] of cases) {
    const note = weeklySubjectGuidance(subject, '11', dayLabelsFor('weekly'));
    assert.ok(note.startsWith(heading), `missing weekly rules for ${subject}`);
    assert.match(note, /single BOW competency/);
    assert.match(note, /ESRU/);
  }
  // Not for daily plans, non-Grade 11, non-SSHS subjects, or other grade levels.
  assert.equal(weeklySubjectGuidance('Effective Communication', '11', dayLabelsFor('daily')), '');
  assert.equal(weeklySubjectGuidance('General Mathematics', '11', dayLabelsFor('daily')), '');
  assert.equal(weeklySubjectGuidance('Effective Communication', '12', dayLabelsFor('weekly')), '');
  assert.equal(weeklySubjectGuidance('Araling Panlipunan', '11', dayLabelsFor('weekly')), '');
  const daily = buildPrompt({
    meta: { ...base, schedule: 'daily' },
    template: getTemplate('ilaw'),
    dayLabels: dayLabelsFor('daily'),
  }).system;
  assert.doesNotMatch(daily, /WEEKLY PLAN RULES FOR/);
});

test('a Three-Term BOW entry is passed to the model', () => {
  const template = getTemplate('dlp');
  const bow = 'Term 2 · Week 4 · AP7KSA-IIb-1.1: Nasusuri ang mga sinaunang kabihasnan';
  const { prompt } = buildPrompt({
    meta: { ...meta, bow },
    template,
    dayLabels: dayLabelsFor('daily'),
  });
  assert.match(prompt, /Three-Term Budget of Work \(BOW\) entry/);
  assert.ok(prompt.includes(bow));
});

test('kit prompt asks for an engaging week-summary deck with layouts', () => {
  const plan = {
    meta: { ...meta, templateName: 'ILAW' },
    days: dayLabelsFor('weekly'),
    sections: [],
  };
  const { system, prompt } = buildKitPrompt({ plan, slides: true, worksheets: true });
  assert.match(system, /SUMMARY of the whole week/);
  assert.match(system, /big-idea/);
  assert.match(system, /vocabulary/);
  assert.match(system, /recap/);
  assert.match(prompt, /layout/);
  assert.match(prompt, /image/);
});

test('kit prompt stays grounded in the plan and its lesson details', () => {
  const plan = {
    meta: { ...meta, bow: 'Term 1 \u00B7 Week 3 \u00B7 AP4AAB-Ic-2' },
    days: dayLabelsFor('weekly'),
    sections: [],
  };
  const { system, prompt } = buildKitPrompt({ plan, slides: true, worksheets: true });
  assert.match(system, /fully based on the lesson plan/);
  assert.match(system, /Do not invent new content/);
  assert.match(system, /same language as the lesson plan/);
  assert.match(system, /Engagement for intermediate grades/);
  assert.match(prompt, /Academic period \(term\/quarter\): 1/);
  assert.match(prompt, /Week: Week 3/);
  assert.match(prompt, /Three-Term Budget of Work \(BOW\) entry: Term 1/);
  assert.match(prompt, /Teacher-provided subtopics/);
  assert.match(prompt, /Classroom context/);
  assert.match(prompt, /Mabolo ES/);
});

test('younger learners get a picture-led engagement guide', () => {
  const plan = {
    meta: { ...meta, gradeLevel: 'K', gradeLabel: 'Kindergarten', language: 'Filipino' },
    days: ['Day 1'],
    sections: [],
  };
  const { system } = buildKitPrompt({ plan, slides: true, worksheets: true });
  assert.match(system, /Engagement for Kindergarten/);
  assert.match(system, /always set image/);
  assert.match(system, /Filipino/);
});

test('kit digest includes quiz questions but never the answers', () => {
  const plan = {
    meta: { ...meta, templateName: 'ILAW' },
    days: dayLabelsFor('weekly'),
    sections: [],
    quiz: {
      enabled: true,
      items: [
        {
          question: 'Ano ang relatibong lokasyon?',
          choices: ['A', 'B'],
          answer: 'A',
          explanation: 'secret explanation',
        },
      ],
    },
  };
  const { prompt } = buildKitPrompt({ plan, slides: true, worksheets: true });
  assert.match(prompt, /Ano ang relatibong lokasyon\?/);
  assert.doesNotMatch(prompt, /secret explanation/);
  assert.match(prompt, /weekly-check worksheet must mirror/);
});

test('quiz instruction only appears when enabled', () => {
  const template = getTemplate('dlp');
  const withQuiz = buildPrompt({ meta, template, dayLabels: dayLabelsFor('daily'), quiz: true }).prompt;
  const withoutQuiz = buildPrompt({ meta, template, dayLabels: dayLabelsFor('daily'), quiz: false }).prompt;
  assert.match(withQuiz, /exactly 5 multiple-choice/);
  assert.doesNotMatch(withoutQuiz, /multiple-choice/);
});

test('quiz instruction follows the requested item count', () => {
  const template = getTemplate('dlp');
  const twenty = buildPrompt({
    meta,
    template,
    dayLabels: dayLabelsFor('daily'),
    quiz: true,
    quizLength: 20,
  }).prompt;
  assert.match(twenty, /exactly 20 multiple-choice/);
  // Unsupported values fall back to the default.
  const odd = buildPrompt({
    meta,
    template,
    dayLabels: dayLabelsFor('daily'),
    quiz: true,
    quizLength: 7,
  }).prompt;
  assert.match(odd, /exactly 5 multiple-choice/);
});

test('lesson prompt describes only the requested companion materials and worksheet codes', () => {
  const template = getTemplate('4as');
  const daily = dayLabelsFor('daily');
  const slidesOnly = buildPrompt({
    meta: { ...meta, schedule: 'daily' },
    template,
    dayLabels: daily,
    slides: true,
    worksheets: false,
  });
  const slidesText = `${slidesOnly.system}\n${slidesOnly.prompt}`;
  assert.match(slidesText, /slide deck/);
  assert.doesNotMatch(slidesText, /worksheet|WS-\d/i);

  const sheetsOnly = buildPrompt({
    meta: { ...meta, schedule: 'daily' },
    template,
    dayLabels: daily,
    slides: false,
    worksheets: true,
  });
  const sheetsText = `${sheetsOnly.system}\n${sheetsOnly.prompt}`;
  assert.match(sheetsText, /worksheets/);
  assert.match(sheetsText, /WS-1/);
  assert.doesNotMatch(sheetsText, /slide deck/i);

  const weeklySheets = buildPrompt({
    meta,
    template: getTemplate('ilaw'),
    dayLabels: dayLabelsFor('weekly'),
    slides: false,
    worksheets: true,
  });
  assert.match(weeklySheets.system, /WS-1/);
  assert.match(weeklySheets.system, /WS-4/);
});

test('kit prompt describes only the requested companion materials', () => {
  const plan = {
    meta: { ...meta, schedule: 'daily' },
    days: dayLabelsFor('daily'),
    sections: [],
  };

  const slidesOnly = buildKitPrompt({ plan, slides: true, worksheets: false });
  assert.match(slidesOnly.prompt, /- slides:/);
  assert.doesNotMatch(slidesOnly.prompt, /WORKSHEET CODES|- worksheets:/);
  assert.doesNotMatch(slidesOnly.prompt, /Synchronization check/);
  assert.doesNotMatch(slidesOnly.system, /On activity slides|- Worksheets:|whole week/);

  const sheetsOnly = buildKitPrompt({ plan, slides: false, worksheets: true });
  assert.match(sheetsOnly.prompt, /WORKSHEET CODES/);
  assert.match(sheetsOnly.prompt, /- worksheets:/);
  assert.doesNotMatch(sheetsOnly.prompt, /- slides:|Deck self-check/);
  assert.doesNotMatch(sheetsOnly.system, /Deck arc|speaker notes|Engagement for/);
});

test('Grade 12 does not get Grade 11 SSHS subject rules', () => {
  assert.equal(subjectGuidance('Effective Communication', '12'), '');
  assert.equal(subjectGuidance('General Mathematics', '12'), '');
  assert.equal(subjectGuidance('Science', '12'), '');
  const template = getTemplate('ilaw');
  const g12 = buildPrompt({
    meta: {
      ...meta,
      gradeLevel: '12',
      gradeLabel: 'Grade 12',
      subject: 'Effective Communication',
      language: 'English',
    },
    template,
    dayLabels: dayLabelsFor('weekly'),
  });
  assert.doesNotMatch(g12.system, /WEEKLY PLAN RULES FOR GRADE 11|Grade 11 SSHS core subject/);
  assert.match(g12.system, /2016 K to 12 Curriculum Guide/);
});

test('Mabisang Komunikasyon locks learner-facing content to Filipino', () => {
  const template = getTemplate('ilaw');
  const { system, prompt } = buildPrompt({
    meta: {
      ...meta,
      gradeLevel: '11',
      gradeLabel: 'Grade 11',
      subject: 'Mabisang Komunikasyon',
      language: 'English',
      quarter: 'Term 2',
    },
    template,
    dayLabels: dayLabelsFor('weekly'),
  });
  assert.match(system, /Mabisang Komunikasyon \(Filipino strand\)/);
  assert.match(system, /Isulat ang lahat ng nilalamang pang-mag-aaral sa Filipino/);
  assert.match(system, /do not mix the other strand/i);
  assert.match(system, /Term 2 focus: academic and technical communication/);
  assert.doesNotMatch(system, /Term 1 focus: personal/);
  assert.match(system, /No competency code, week number, or unpacked targets are bundled/);
  assert.match(prompt, /^Language: Filipino$/m);
  assert.match(prompt, /do not invent codes/);
});

test('Effective Communication locks learner-facing content to English', () => {
  const template = getTemplate('ilaw');
  const { system, prompt } = buildPrompt({
    meta: {
      ...meta,
      gradeLevel: '11',
      gradeLabel: 'Grade 11',
      subject: 'Effective Communication',
      language: 'Filipino',
      bow: 'Term 3 · Workplace Communication\nIdentify how language, tone, and structure suit professional audiences.',
    },
    template,
    dayLabels: dayLabelsFor('weekly'),
  });
  assert.match(system, /Effective Communication \(English strand\)/);
  assert.match(system, /Write all learner-facing content in English/);
  assert.match(system, /Term 3 focus: workplace and professional communication/);
  assert.match(prompt, /^Language: English$/m);
});

test('combined EC/MK subject uses the selected language as the strand', () => {
  const template = getTemplate('ilaw');
  const filipino = buildPrompt({
    meta: {
      ...meta,
      gradeLevel: '11',
      gradeLabel: 'Grade 11',
      subject: 'Effective Communication and Mabisang Komunikasyon',
      language: 'Filipino',
      quarter: 'Term 1',
    },
    template,
    dayLabels: dayLabelsFor('weekly'),
  });
  assert.match(filipino.system, /combined subject name; Language \(Filipino\) sets the strand/);
  assert.match(filipino.system, /Mabisang Komunikasyon \(Filipino strand\)/);
  assert.match(filipino.prompt, /^Language: Filipino$/m);

  const english = buildPrompt({
    meta: {
      ...meta,
      gradeLevel: '11',
      gradeLabel: 'Grade 11',
      subject: 'EC/MK',
      language: 'English',
      quarter: 'Term 1',
    },
    template,
    dayLabels: dayLabelsFor('weekly'),
  });
  assert.match(english.system, /Effective Communication \(English strand\)/);
  assert.match(english.system, /Write all learner-facing content in English/);
  assert.match(english.prompt, /^Language: English$/m);
});

test('daily kit prompt uses lesson wording instead of weekly wording', () => {
  const plan = {
    meta: {
      ...meta,
      schedule: 'daily',
      gradeLevel: '11',
      gradeLabel: 'Grade 11',
      subject: 'Mabisang Komunikasyon',
      language: 'English',
    },
    days: ['Day 1'],
    sections: [],
    quiz: {
      enabled: true,
      items: [{ question: 'Tanong?', choices: ['A', 'B', 'C', 'D'], answer: 'A', explanation: 'Dahilan.' }],
    },
  };
  const { system, prompt } = buildKitPrompt({ plan, slides: true, worksheets: true });
  assert.match(prompt, /lesson-check worksheet must mirror/);
  assert.doesNotMatch(prompt, /weekly-check worksheet/);
  assert.match(system, /Mabisang Komunikasyon \(Filipino strand\)/);
  assert.match(system, /Isulat ang lahat ng nilalamang pang-mag-aaral sa Filipino/);
});
