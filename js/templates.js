/**
 * Template definitions: the single source of truth.
 *
 * Every consumer derives from these:
 *  - schema.js   builds the Gemini responseSchema
 *  - prompt.js   describes each field to the model
 *  - ir.js       normalizes AI output into the LessonPlan IR
 *  - editor.js   renders editable cells
 *  - export.js   renders the docx tables
 *
 * Section kinds:
 *  - 'text'  value per slot is one string
 *  - 'list'  value per slot is an array of strings
 * perDay: true  -> one slot per day column
 * perDay: false -> one shared slot for the whole plan
 */

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export function dayLabelsFor(schedule) {
  return schedule === 'weekly' ? WEEKDAYS.slice() : ['Day 1'];
}

const ILAW_SECTIONS = [
  {
    id: 'intentions',
    label: 'Intentions',
    kind: 'text',
    perDay: false,
    hint: 'Big idea of the lesson and what learners should master by the end.',
    schemaDescription:
      'Shared big idea: 2-4 sentences on what learners should master by the end and why it matters.',
  },
  {
    id: 'competency',
    label: 'Learning Competency',
    kind: 'text',
    perDay: false,
    hint: 'Curriculum competency/ies targeted; include the code only if given.',
    schemaDescription:
      'The curriculum learning competency/ies targeted. Use the teacher/BOW competency and code when provided; if no code is provided, write it in words and do not invent one.',
  },
  {
    id: 'performanceStandard',
    label: 'Performance Standard',
    kind: 'text',
    perDay: false,
    hint: 'Performance standard from the curriculum.',
    schemaDescription: 'The performance standard applicable to the sessions.',
  },
  {
    id: 'contentStandard',
    label: 'Content Standard',
    kind: 'text',
    perDay: false,
    hint: 'Content standard from the curriculum.',
    schemaDescription: 'The content standard applicable to the sessions.',
  },
  {
    id: 'dayCompetencies',
    label: 'Learning Competencies (per day)',
    kind: 'list',
    perDay: true,
    hint: 'Specific competency worked on that day.',
    schemaDescription:
      'For that day: 1-3 specific learning competencies that the session targets. Use codes only when the teacher/BOW provides them; otherwise write them in words and do not invent codes.',
  },
  {
    id: 'objectives',
    label: 'Learning Objectives',
    kind: 'list',
    perDay: true,
    hint: 'Smaller knowledge/skill objectives shown by the end of the session.',
    schemaDescription:
      'For that day: 2-4 observable, measurable objectives (knowledge, skill, attitude) starting with verbs.',
  },
  {
    id: 'sessionTopic',
    label: 'Learning Session Topic',
    kind: 'text',
    perDay: true,
    hint: 'Topic or focus of the session.',
    schemaDescription: 'For that day: the session topic in one short line.',
  },
  {
    id: 'context',
    label: 'Learning Context',
    kind: 'text',
    perDay: false,
    hint: 'Observation of learners: strengths, interests, barriers.',
    schemaDescription:
      'Shared: 3-5 sentences grounded in the teacher-provided classroom context (class size, materials, learner needs).',
  },
  {
    id: 'experience',
    label: 'Learning Experience',
    kind: 'text',
    perDay: true,
    hint: 'Purposeful activities and interactions for the session.',
    schemaDescription:
      'For that day: the full learning experience flow with concrete activities, questions, and grouping. For kindergarten follow the blocks of time (arrival, meeting time, work period, circle time, recess, quiet time, indoor/outdoor play, wrap-up, dismissal). Separate blocks with NEW LINES.',
  },
  {
    id: 'resources',
    label: 'Learning Resources',
    kind: 'list',
    perDay: true,
    hint: 'Materials available and inclusive alternatives.',
    schemaDescription:
      'For that day: 3-6 learning resources/materials that fit the classroom context, including simple alternatives (chalkboard, charts, recycled materials) when technology is limited.',
  },
  {
    id: 'integration',
    label: 'Opportunities for Integration',
    kind: 'text',
    perDay: false,
    hint: 'Meaningful links to other learning areas or technology.',
    schemaDescription:
      'Shared: 2-4 sentences on meaningful integration with other learning areas, values, or local context. Write N/A only if truly none.',
  },
  {
    id: 'assessment',
    label: 'Assessment (Formative)',
    kind: 'text',
    perDay: true,
    hint: 'Task or questions to check learning and give feedback.',
    schemaDescription:
      'For that day: a formative assessment task or questions with expected responses, plus how learners can ask for guidance and what accommodations are available.',
  },
  {
    id: 'extendedLearning',
    label: 'Extended Learning Opportunities',
    kind: 'text',
    perDay: true,
    hint: 'Out-of-class reinforcement or support.',
    schemaDescription:
      'For that day: 2-3 realistic out-of-class activities (family-friendly, no internet required) that reinforce or extend learning.',
  },
  {
    id: 'reflection',
    label: 'Reflections',
    kind: 'text',
    perDay: true,
    hint: 'What to change next session; pre-planned reflection prompt.',
    schemaDescription:
      'For that day: a short reflection prompt for the teacher plus 1-2 sentences on what evidence to look for.',
  },
];

const DLL_SECTIONS = [
  {
    id: 'standards',
    label: 'I. Objectives (Standards)',
    kind: 'text',
    perDay: false,
    hint: 'Content and performance standards.',
    schemaDescription:
      'Shared: the content standard and performance standard for the week, written as two short paragraphs.',
  },
  {
    id: 'competencies',
    label: 'Learning Competencies',
    kind: 'list',
    perDay: true,
    hint: 'Curriculum competencies for the day; include codes only if given.',
    schemaDescription:
      'For that day: 1-3 curriculum learning competencies. Use codes only when the teacher/BOW provides them; otherwise write them in words and do not invent codes.',
  },
  {
    id: 'objectives',
    label: 'Learning Objectives',
    kind: 'list',
    perDay: true,
    hint: 'Knowledge, skills, and attitude objectives.',
    schemaDescription: 'For that day: 2-4 measurable objectives.',
  },
  {
    id: 'content',
    label: 'II. Content',
    kind: 'text',
    perDay: true,
    hint: 'Subject matter for the day.',
    schemaDescription: 'For that day: the content/subject matter, one or two sentences plus key concepts.',
  },
  {
    id: 'resources',
    label: 'III. Learning Resources',
    kind: 'list',
    perDay: true,
    hint: 'References and materials.',
    schemaDescription: 'For that day: references (books/pages) and materials available in a typical classroom.',
  },
  {
    id: 'procedure',
    label: 'IV. Procedures',
    kind: 'text',
    perDay: true,
    hint: 'Before/during/after lesson with teacher and learner activities.',
    schemaDescription:
      'For that day: the full procedure with clearly labeled parts (Review previous lesson, Establish purpose, Presentation/examples, Guided practice, Independent practice, Generalization, Evaluation, Assignment). Include concrete teacher moves and anticipated learner responses. Separate parts with NEW LINES.',
  },
  {
    id: 'remarks',
    label: 'V. Remarks',
    kind: 'text',
    perDay: true,
    hint: 'Notes on pacing, learner needs, or follow-up.',
    schemaDescription:
      'For that day: 1-2 sentences of remarks (pacing, learners needing remediation, materials to prepare).',
  },
  {
    id: 'reflection',
    label: 'VI. Reflection',
    kind: 'text',
    perDay: false,
    hint: 'Learners at 80%, remediation count, difficulties, innovations.',
    schemaDescription:
      'Shared: a reflection block with prompts about the number of learners who mastered the lesson (80%+), those needing remediation/reinforcement, difficulties met, and teaching innovations to share.',
  },
];

const DLP_SECTIONS = [
  {
    id: 'objectives',
    label: 'I. Objectives',
    kind: 'list',
    perDay: false,
    hint: 'Content standard, performance standard, and objectives.',
    schemaDescription:
      'The content standard, performance standard, and 3-5 measurable objectives for the lesson.',
  },
  {
    id: 'subjectMatter',
    label: 'II. Subject Matter',
    kind: 'text',
    perDay: false,
    hint: 'Topic, references, and materials.',
    schemaDescription: 'Topic, references, and materials. One short paragraph plus a line of materials.',
  },
  {
    id: 'procedure',
    label: 'III. Procedure',
    kind: 'text',
    perDay: false,
    hint: 'Detailed teacher and learner activities.',
    schemaDescription:
      'The detailed procedure with labeled parts: Preliminary activities (prayer, attendance, review), Motivation, Presentation, Discussion/Analysis, Guided practice, Generalization, Application. Write teacher activity and expected learner response. Separate parts with NEW LINES.',
  },
  {
    id: 'evaluation',
    label: 'IV. Evaluation',
    kind: 'text',
    perDay: false,
    hint: 'Assessment items with answer key.',
    schemaDescription:
      'A formative evaluation with 5 items (mixed formats) and an answer key. Keep items grade-appropriate.',
  },
  {
    id: 'assignment',
    label: 'V. Assignment',
    kind: 'text',
    perDay: false,
    hint: 'Homework that reinforces the lesson.',
    schemaDescription: 'A short assignment with clear directions, doable without internet.',
  },
  {
    id: 'remarks',
    label: 'VI. Remarks / Reflection',
    kind: 'text',
    perDay: false,
    hint: 'What worked, what to adjust.',
    schemaDescription: '2-4 sentences: reflection prompts and what to adjust next time.',
  },
];

const FOUR_AS_SECTIONS = [
  {
    id: 'objectives',
    label: 'Objectives',
    kind: 'list',
    perDay: false,
    hint: 'Expected outcomes by the end of the lesson.',
    schemaDescription: '3-5 measurable objectives.',
  },
  {
    id: 'subjectMatter',
    label: 'Subject Matter',
    kind: 'text',
    perDay: false,
    hint: 'Topic, references, materials.',
    schemaDescription: 'Topic, references, and materials in 2-3 sentences.',
  },
  {
    id: 'activity',
    label: 'Activity',
    kind: 'text',
    perDay: false,
    hint: 'Motivational or exploratory task.',
    schemaDescription:
      'A short, engaging activity (game, puzzle, picture prompt, or group task) that surfaces what learners already know. Include directions and expected output.',
  },
  {
    id: 'analysis',
    label: 'Analysis',
    kind: 'text',
    perDay: false,
    hint: 'Questions that process the activity.',
    schemaDescription:
      '5-8 guiding questions that connect the activity to the concept, with expected answers.',
  },
  {
    id: 'abstraction',
    label: 'Abstraction',
    kind: 'text',
    perDay: false,
    hint: 'Concept explanation and examples.',
    schemaDescription:
      'The key concept explanation: definition, examples and non-examples, and how the teacher will make it concrete. Include a short guided discussion.',
  },
  {
    id: 'application',
    label: 'Application',
    kind: 'text',
    perDay: false,
    hint: 'Practice task in a new context.',
    schemaDescription:
      'A group or individual application task in a new context, with mechanics, expected output, and how the teacher will monitor.',
  },
  {
    id: 'assessment',
    label: 'Assessment',
    kind: 'text',
    perDay: false,
    hint: 'Quick check of mastery.',
    schemaDescription: '5 assessment items (mixed formats) with answer key.',
  },
  {
    id: 'assignment',
    label: 'Assignment',
    kind: 'text',
    perDay: false,
    hint: 'Reinforcement at home.',
    schemaDescription: 'A short, internet-free assignment with directions.',
  },
];

export const TEMPLATES = {
  ilaw: {
    id: 'ilaw',
    name: 'ILAW',
    fullName: 'ILAW Framework (Intentions, Learning Experience, Assessment, Ways Forward)',
    description: 'Intentions, Learning Experience, Assessment, Ways Forward.',
    schedules: ['daily', 'weekly'],
    sections: ILAW_SECTIONS,
    guide:
      'Follow the ILAW flow: Intentions (what and why) -> Learning Experience (concrete activities) -> Assessment (formative) -> Ways Forward (extended learning and reflection). Keep the matrix readable; each day should stand on its own.',
  },
  dll: {
    id: 'dll',
    name: 'DLL',
    fullName: 'MATATAG / DO 42 Daily Lesson Log (weekly matrix)',
    description: 'Weekly matrix: objectives, content, resources, procedure, remarks, reflection.',
    schedules: ['weekly'],
    sections: DLL_SECTIONS,
    guide:
      'This is a Daily Lesson Log weekly matrix. Each day column must contain its own complete lesson, but the week must build coherently: Monday introduces, Tuesday-Wednesday develop, Thursday applies, Friday assesses and remediates.',
  },
  dlp: {
    id: 'dlp',
    name: 'DLP',
    fullName: 'MATATAG / DO 42 Detailed Lesson Plan',
    description: 'Detailed lesson plan with full procedure, evaluation, assignment.',
    schedules: ['daily'],
    sections: DLP_SECTIONS,
    guide:
      'This is a Detailed Lesson Plan. The procedure must be genuinely detailed: teacher activity, anticipated learner response, transitions, and questions. Avoid vague statements like "discuss the topic".',
  },
  '4as': {
    id: '4as',
    name: '4As',
    fullName: '4As Format (Activity, Analysis, Abstraction, Application)',
    description: 'Activity, Analysis, Abstraction, Application.',
    schedules: ['daily'],
    sections: FOUR_AS_SECTIONS,
    guide:
      'Follow the 4As strictly: the Activity must generate data/experience, the Analysis must process it with questions, the Abstraction must name the concept, and the Application must transfer it to a new context.',
  },
};

export function getTemplate(id) {
  return TEMPLATES[id] || TEMPLATES.ilaw;
}

/**
 * Worksheet codes are rule-based so the lesson plan, slides and worksheets
 * stay synchronized: weekly plans use one worksheet per activity day
 * (Tue=WS-1 ... Fri=WS-4); a single-day plan uses WS-1.
 */
export const WEEKLY_WORKSHEET_CODES = ['WS-1', 'WS-2', 'WS-3', 'WS-4'];

export function worksheetCodesFor(dayCount) {
  return dayCount > 1 ? WEEKLY_WORKSHEET_CODES.slice() : ['WS-1'];
}

export function worksheetDayHint(dayLabels, code) {
  if (dayLabels.length === 1) return `${dayLabels[0]} (${code})`;
  const index = WEEKLY_WORKSHEET_CODES.indexOf(code);
  return index >= 0 && dayLabels[index + 1] ? `${dayLabels[index + 1]} (${code})` : code;
}
