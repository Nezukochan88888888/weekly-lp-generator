/** App controller: form <-> state <-> AI <-> editors <-> exports. */
import { CONFIG, PROVIDERS } from './config.js';
import {
  state,
  persist,
  saveDraft,
  loadDraft,
  clearDraft,
  exportAllData,
  importAllData,
  switchProvider,
  currentModel,
  setModelForCurrent,
} from './state.js';
import { getTemplate, dayLabelsFor, worksheetCodesFor } from './templates.js';
import { buildResponseSchema, buildKitSchema } from './schema.js';
import { buildPrompt, buildKitPrompt } from './prompt.js';
import { createAIProvider, providerPreset } from './ai.js';
import { blankIR, normalizeAI, normalizeKit, validateIR, worksheetSyncIssues } from './ir.js';
import { generateSlideImages, geminiImageProvider, hfSpaceImageProvider } from './imagegen.js';
import {
  bowEntriesFor,
  bowCoverageFor,
  bowCoverageNote,
  bowPeriodsFor,
  bowCurriculaFor,
  bowEntryById,
  bowEntryLabel,
  bowEntryMatches,
  bowEntryNote,
  formatBowEntry,
} from './bow.js';
import { renderPlan, renderSlidesEditor, renderWorksheetsEditor, renderDesignEditor } from './editor.js';
import { renderNotebookEditor } from './notebook-editor.js';
import { exportDocx, exportSlidesPptx, exportWorksheetsDocx, printPlan } from './export.js';
import { normalizeDesign } from './design.js';
import { ecmkProfile, effectiveLanguageFor, subjectHint } from './subjects.js';
import { defaultSlideDay, nextWorksheetCode } from './kit-ops.js';
import { DEMOS } from './demo.js';
import { $, $$, debounce, downloadText, readFileText, readFileDataUrl, compressImage } from './utils.js';

const FORM_DEFAULTS = {
  gradeLevel: '3',
  trackStrand: '',
  subject: '',
  language: 'English',
  template: 'ilaw',
  schedule: 'weekly',
  quarter: 'Term 1',
  week: '',
  competency: '',
  bow: '',
  topic: '',
  subtopics: '',
  context: '',
  quiz: true,
  quizLength: '5',
  slides: true,
  worksheets: true,
};

const PROFILE_FIELDS = [
  'region',
  'division',
  'school',
  'teacher',
  'teacherPosition',
  'section',
  'schoolYear',
  'checkedBy',
  'checkedByPosition',
  'notedBy',
  'notedByPosition',
];

state.form = { ...FORM_DEFAULTS, ...state.form };

const persistFormSoon = debounce(() => persist.form(), 400);
const persistProfileSoon = debounce(() => persist.profile(), 400);
const saveDraftSoon = debounce(() => saveKitNow(), 500);

let toastTimer = null;
let progressTimer = null;
let progressStartedAt = 0;
let progressMessage = '';
let activeProvider = null;
let activeTab = 'plan';

function gradeLabel(grade) {
  const value = String(grade);
  if (value === 'K') return 'Kindergarten';
  return `Grade ${value}`;
}

function kit() {
  return { plan: state.ir, slides: state.slides, worksheets: state.worksheets, design: state.design };
}

/**
 * The draft as persisted: AI illustrations are big base64 data URIs, so they
 * stay in memory for the session and are never written to localStorage
 * (which would blow its quota and silently lose the whole draft).
 */
function draftKit() {
  const saved = kit();
  saved.slides = state.slides.map((slide) =>
    String(slide?.image || '').startsWith('data:') ? { ...slide, image: '' } : slide
  );
  return saved;
}

function saveKitNow() {
  if (state.ir) saveDraft(draftKit());
}

function normalizeKitPayload(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (payload.plan && payload.plan.sections) {
    return {
      plan: payload.plan,
      slides: Array.isArray(payload.slides) ? payload.slides : [],
      worksheets: Array.isArray(payload.worksheets) ? payload.worksheets : [],
      design: payload.design ? normalizeDesign(payload.design) : null,
    };
  }
  if (payload.sections) return { plan: payload, slides: [], worksheets: [], design: null };
  return null;
}

function toast(message, kind = 'info', duration = 3500) {
  const node = $('#toast');
  node.textContent = message;
  node.dataset.kind = kind;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.hidden = true;
  }, duration);
}

function fillInputsFromState() {
  $$('#form-panel [name]').forEach((input) => {
    const name = input.name;
    let value;
    if (PROFILE_FIELDS.includes(name)) value = state.profile[name];
    else if (name === 'paper') value = state.settings.paper;
    else if (name === 'model') value = currentModel();
    else value = state.form[name];

    if (input.type === 'checkbox') {
      input.checked = value == null ? ['quiz', 'slides', 'worksheets'].includes(name) : Boolean(value);
    } else {
      input.value = value == null ? '' : value;
    }
  });
  $('#api-key').value = state.apiKey || '';
  $('#remember-key').checked = Boolean(state.settings.rememberKey);
}

/** Syncs the API panel (provider select, labels, links, placeholders). */
function syncProviderUI() {
  const providerId = state.settings.provider;
  const preset = providerPreset(providerId);
  const select = $('#api-provider');
  if (select) {
    if (!select.options.length) {
      for (const [id, item] of Object.entries(PROVIDERS)) {
        const option = document.createElement('option');
        option.value = id;
        option.textContent = item.badge ? `${item.label} (${item.badge})` : item.label;
        select.append(option);
      }
    }
    select.value = providerId;
  }
  const keyNote = $('#api-key-note');
  if (keyNote) keyNote.textContent = preset.keyNote;
  const keyLabel = $('#api-key-label');
  if (keyLabel) keyLabel.textContent = preset.keyLabel;
  const keyInput = $('#api-key');
  if (keyInput) keyInput.placeholder = preset.keyPlaceholder;
  const modelInput = $('input[name="model"]');
  if (modelInput) modelInput.placeholder = preset.modelPlaceholder;
  const modelNote = $('#api-model-note');
  if (modelNote) modelNote.textContent = preset.modelNote;
  const keyLink = $('#api-key-link');
  if (keyLink) {
    keyLink.href = preset.keyUrl;
    keyLink.textContent = preset.keyLinkLabel;
  }
}

function onProviderChange(providerId) {
  if (state.busy || !switchProvider(providerId)) {
    const select = $('#api-provider');
    if (select) select.value = state.settings.provider;
    return;
  }
  $('#api-key').value = state.apiKey || '';
  const modelInput = $('input[name="model"]');
  if (modelInput) modelInput.value = currentModel();
  $('#api-message').textContent = '';
  syncProviderUI();
  updateApiStatus();
}

function syncDependentFields() {
  const template = getTemplate(state.form.template);
  const scheduleEl = $('select[name="schedule"]');

  Array.from(scheduleEl.options).forEach((option) => {
    option.disabled = !template.schedules.includes(option.value);
  });
  if (!template.schedules.includes(state.form.schedule)) {
    state.form.schedule = template.schedules[0];
  }
  scheduleEl.value = state.form.schedule;

  $('#subtopics-field').hidden = state.form.schedule !== 'weekly';
  const grade = String(state.form.gradeLevel);
  $('#track-field').hidden = !(grade === '11' || grade === '12');
  const quizLengthEl = $('#quiz-length');
  if (quizLengthEl) quizLengthEl.disabled = !state.form.quiz;
  syncSubjectGuidance();
  syncBowPicker();
}

/**
 * Shows the EC/MK strand hint and locks the plan language to the selected
 * Grade 11 SSHS strand (Effective Communication = English, Mabisang
 * Komunikasyon = Filipino). Other subjects leave the language choice free.
 */
function syncSubjectGuidance() {
  const grade = String(state.form.gradeLevel || '');
  const subject = state.form.subject || '';
  const language = state.form.language || 'English';
  const hintEl = $('#subject-hint');
  const languageEl = $('select[name="language"]');
  const hint = subjectHint(subject, grade, language);
  if (hintEl) {
    hintEl.textContent = hint;
    hintEl.hidden = !hint;
  }
  const profile = ecmkProfile(subject, grade, language);
  const locked = Boolean(profile?.gradeOk && profile?.lockedLanguage);
  if (locked && state.form.language !== profile.language) {
    state.form.language = profile.language;
    persistFormSoon();
  }
  if (languageEl) {
    if (locked) languageEl.value = profile.language;
    languageEl.disabled = locked;
  }
}

function issueSummary(issues) {
  const shown = issues
    .slice(0, 3)
    .map((issue) => issue.message)
    .join(' ');
  return `${shown}${issues.length > 3 ? ` (+${issues.length - 3} more)` : ''}`;
}

/**
 * Rebuilds the bundled BOW picker for the current grade/subject/period.
 * Keeps the current selection when it is still valid.
 */
function syncBowPicker() {
  const periodEl = $('#bow-period');
  const entryEl = $('#bow-entry');
  if (!periodEl || !entryEl) return;

  const grade = String(state.form.gradeLevel || '');
  const subject = state.form.subject || '';
  const filter = $('#bow-filter') ? $('#bow-filter').value : '';
  const curriculumEl = $('#bow-curriculum');
  const previousPeriod = periodEl.value;
  const previousEntry = entryEl.value;

  const periods = bowPeriodsFor({ grade, subject });
  periodEl.replaceChildren(new Option('All periods', ''));
  for (const period of periods) periodEl.append(new Option(period, period));
  if (periods.includes(previousPeriod)) periodEl.value = previousPeriod;

  if (curriculumEl) {
    const previousCurriculum = curriculumEl.value;
    const curricula = bowCurriculaFor({ grade, subject });
    curriculumEl.replaceChildren(new Option('All curricula', ''));
    for (const curriculum of curricula) curriculumEl.append(new Option(curriculum, curriculum));
    if (curricula.includes(previousCurriculum)) curriculumEl.value = previousCurriculum;
  }

  const entries = bowEntriesFor({
    grade,
    subject,
    period: periodEl.value,
    curriculum: curriculumEl ? curriculumEl.value : '',
  }).filter((entry) => bowEntryMatches(entry, filter));
  entryEl.replaceChildren(
    new Option(
      entries.length
        ? `Choose an entry… (${entries.length}${filter.trim() ? ' matching' : ''})`
        : 'No bundled BOW for this selection',
      ''
    )
  );
  for (const entry of entries) entryEl.append(new Option(bowEntryLabel(entry), entry.id));
  if (entries.some((entry) => entry.id === previousEntry)) entryEl.value = previousEntry;

  updateBowSourceNote();
}

function updateBowSourceNote() {
  const note = $('#bow-source-note');
  const summaryCount = $('#bow-summary-count');
  const entry = bowEntryById($('#bow-entry').value);
  const grade = String(state.form.gradeLevel || '');
  const subject = state.form.subject || '';

  const coverage = bowCoverageFor({ grade, subject });

  if (summaryCount) {
    if (!subject.trim()) {
      summaryCount.textContent = 'Choose subject';
    } else {
      summaryCount.textContent = coverage.entries ? `${coverage.entries} bundled` : 'Manual paste';
    }
  }

  if (!note) return;
  note.textContent = entry ? bowEntryNote(entry) : bowCoverageNote({ grade, subject });
}

/** Fills the BOW field (and an empty competency field) from the picked entry. */
function applyBowEntry() {
  const entry = bowEntryById($('#bow-entry').value);
  if (!entry) return;

  const text = formatBowEntry(entry);
  state.form.bow = text;
  $('textarea[name="bow"]').value = text;
  persistFormSoon();

  const competencyEl = $('textarea[name="competency"]');
  if (competencyEl && !competencyEl.value.trim()) {
    const competency = entry.code ? `${entry.code}: ${entry.competency}` : entry.competency;
    competencyEl.value = competency;
    state.form.competency = competency;
  }
  updateBowSourceNote();
}

function onFormInput(event) {
  const input = event.target;
  if (
    !(
      input instanceof HTMLInputElement ||
      input instanceof HTMLSelectElement ||
      input instanceof HTMLTextAreaElement
    )
  ) {
    return;
  }
  if (input.id === 'api-key') return;
  if (input.id === 'api-provider') {
    onProviderChange(input.value);
    return;
  }
  if (input.id === 'remember-key') {
    state.settings.rememberKey = input.checked;
    persist.settings();
    if (state.apiKey) persist.key();
    return;
  }

  const name = input.name;
  if (!name) return;
  const value = input.type === 'checkbox' ? input.checked : input.value;

  if (name === 'paper') {
    state.settings.paper = value;
    persist.settings();
    updateToolbarState();
  } else if (name === 'model') {
    setModelForCurrent(value);
  } else if (PROFILE_FIELDS.includes(name)) {
    state.profile[name] = value;
    persistProfileSoon();
  } else {
    state.form[name] = value;
    persistFormSoon();
  }
  syncDependentFields();
  if (name === 'template' || name === 'schedule') {
    syncBlankPlanToForm();
  }
}

function collectMeta() {
  const form = state.form;
  return {
    template: form.template,
    templateName: getTemplate(form.template).name,
    schedule: form.schedule,
    gradeLevel: String(form.gradeLevel),
    gradeLabel: gradeLabel(form.gradeLevel),
    trackStrand: form.trackStrand || '',
    subject: form.subject || '',
    language: effectiveLanguageFor(form.subject, form.gradeLevel, form.language || 'English'),
    quarter: form.quarter || '',
    week: form.week || '',
    dateRange: '',
    schoolYear: state.profile.schoolYear || '',
    region: state.profile.region || '',
    division: state.profile.division || '',
    school: state.profile.school || '',
    teacher: state.profile.teacher || '',
    teacherPosition: state.profile.teacherPosition || 'Teacher',
    section: state.profile.section || '',
    checkedBy: state.profile.checkedBy || '',
    checkedByPosition: state.profile.checkedByPosition || 'Master Teacher I',
    notedBy: state.profile.notedBy || '',
    notedByPosition: state.profile.notedByPosition || 'School Principal',
    topic: form.topic || '',
    competency: form.competency || '',
    bow: form.bow || '',
    context: form.context || '',
    subtopics: form.subtopics || '',
  };
}

function updateTabCounts() {
  $('#slides-count').textContent = String(state.slides.length);
  $('#worksheets-count').textContent = String(state.worksheets.length);
}

function setActiveTab(tab) {
  activeTab = tab;
  $$('.tab').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tab === tab);
    button.setAttribute('aria-selected', button.dataset.tab === tab ? 'true' : 'false');
  });
  $('#panel-plan').hidden = tab !== 'plan';
  $('#panel-slides').hidden = tab !== 'slides';
  $('#panel-worksheets').hidden = tab !== 'worksheets';
  $('#panel-notebook').hidden = tab !== 'notebook';
  $('#panel-design').hidden = tab !== 'design';

  if (tab === 'notebook' && state.ir) {
    renderNotebookPanel();
  }

  updateToolbarState();
}

function updateToolbarState() {
  const hasPlan = Boolean(state.ir);
  const exportButton = $('#btn-export');
  const paperIndicator = $('#paper-indicator');
  if (activeTab === 'slides') {
    exportButton.textContent = 'Export Slides (.pptx)';
    exportButton.disabled = !(hasPlan && state.slides.length);
  } else if (activeTab === 'worksheets') {
    exportButton.textContent = 'Export Worksheets (.docx)';
    exportButton.disabled = !(hasPlan && state.worksheets.length);
  } else if (activeTab === 'notebook') {
    exportButton.textContent = 'Export Slides (.pptx)';
    exportButton.disabled = !(hasPlan && state.slides.length);
  } else {
    exportButton.textContent = 'Export Plan (.docx)';
    exportButton.disabled = !hasPlan;
  }
  if (paperIndicator) {
    paperIndicator.hidden = activeTab === 'slides' || activeTab === 'design' || activeTab === 'notebook';
    paperIndicator.textContent = state.settings.paper || 'A4';
  }
  const printButton = $('#btn-print');
  printButton.disabled = !hasPlan || activeTab !== 'plan';
  printButton.title =
    activeTab === 'plan'
      ? 'Print the lesson plan'
      : 'Switch to the Lesson Plan tab to print';
  $('#btn-save-json').disabled = !hasPlan;
}

function renderPlanPanel() {
  renderPlan($('#preview'), state.ir, {
    template: getTemplate(state.ir.meta.template),
    onChange: () => saveDraftSoon(),
  });
}

function updateWorksheetSyncBanner() {
  const note = $('#worksheets-editor .kit-sync-note');
  const toolbar = $('#worksheets-editor .kit-toolbar');
  if (!toolbar) return;
  const statusWrap = toolbar.querySelector('.kit-jump-group');
  if (!statusWrap) return;
  const missing = state.ir ? worksheetSyncIssues(state.ir, state.worksheets) : [];
  if (missing.length) {
    const text = `Referenced in the lesson plan but missing here: ${missing.join(', ')}.`;
    if (note) {
      note.textContent = text;
    } else {
      const next = document.createElement('p');
      next.className = 'kit-sync-note';
      next.textContent = text;
      statusWrap.append(next);
    }
  } else if (note) {
    note.remove();
  }
}

function syncKitAddButtons() {
  document.querySelectorAll('.kit-add-btn').forEach((button) => {
    button.disabled = Boolean(state.busy);
  });
}

function renderKitEditors() {
  const missingWorksheets = state.ir ? worksheetSyncIssues(state.ir, state.worksheets) : [];
  renderSlidesEditor($('#slides-editor'), state.slides, {
    days: state.ir ? state.ir.days : [],
    subject: state.form.subject || '',
    gradeLevel: state.form.gradeLevel || '',
    design: state.design,
    onAddSlide: () => {
      if (state.busy) return undefined;
      const defaultDay = defaultSlideDay(state.slides, state.ir?.days || []);
      state.slides.push({
        day: defaultDay,
        type: 'content',
        title: 'New slide',
        bullets: [],
        notes: '',
        worksheetCode: '',
        layout: 'auto',
        image: '',
      });
      updateTabCounts();
      updateToolbarState();
      saveDraftSoon();
      return state.slides.length - 1;
    },
    onChange: () => {
      updateTabCounts();
      updateToolbarState();
      saveDraftSoon();
    },
  });
  renderWorksheetsEditor($('#worksheets-editor'), state.worksheets, {
    missingWorksheets,
    onAddWorksheet: () => {
      if (state.busy) return;
      const nextCode = nextWorksheetCode(state.worksheets);
      state.worksheets.push({
        code: nextCode,
        title: 'New worksheet',
        directions: '',
        items: [],
        answerKey: [],
      });
      updateTabCounts();
      updateToolbarState();
      renderKitEditors();
      saveDraftSoon();
    },
    onChange: (meta) => {
      updateTabCounts();
      updateToolbarState();
      if (meta?.rerender) renderKitEditors();
      else if (meta?.refreshSync) updateWorksheetSyncBanner();
      saveDraftSoon();
    },
  });
  updateTabCounts();
  syncKitAddButtons();
}

function applyDesign(next) {
  state.design = normalizeDesign(next);
  persist.design();
  renderDesignPanel();
  renderKitEditors();
  saveDraftSoon();
}

function renderDesignPanel() {
  renderDesignEditor($('#design-editor'), state.design, {
    onChange: applyDesign,
    onLogo: addLogo,
    onLogoRemove: () => applyDesign({ ...state.design, logo: '' }),
  });
}

function renderNotebookPanel() {
  if (!state.ir) return;
  renderNotebookEditor($('#notebook-panel'), {
    ir: state.ir,
    slides: state.slides,
    worksheets: state.worksheets,
    design: state.design,
  });
}

async function addLogo(file) {
  try {
    const dataUrl = await readFileDataUrl(file);
    const compressed = await compressImage(dataUrl, 256);
    applyDesign({ ...state.design, logo: compressed });
    toast('School logo added.', 'success');
  } catch (error) {
    console.error(error);
    toast('Could not read that image. Try a PNG or JPG.', 'error');
  }
}

function setPlan(ir, { save = true, slides = [], worksheets = [], design = null } = {}) {
  state.ir = ir;
  state.slides = slides;
  state.worksheets = worksheets;
  if (design) state.design = normalizeDesign(design);
  $('#empty-state').hidden = true;
  renderPlanPanel();
  renderKitEditors();
  renderDesignPanel();
  updateToolbarState();
  if (save) saveKitNow();
}

function setExtras(slides, worksheets) {
  state.slides = slides;
  state.worksheets = worksheets;
  renderKitEditors();
  if (activeTab === 'notebook') renderNotebookPanel();
  updateToolbarState();
  saveKitNow();
}

function progressText() {
  const seconds = Math.max(0, Math.round((Date.now() - progressStartedAt) / 1000));
  return seconds ? `${progressMessage} (${seconds}s)` : progressMessage;
}

function tickProgress() {
  $('#progress-text').textContent = progressText();
}

function stopProgress() {
  if (progressTimer) clearInterval(progressTimer);
  progressTimer = null;
  progressMessage = '';
  $('#progress-text').textContent = '';
}

function setBusy(busy, message = '') {
  state.busy = busy;
  $('#progress').hidden = !busy;
  $('#btn-cancel').hidden = !busy;
  if (busy) {
    if (!progressTimer) {
      progressStartedAt = Date.now();
      progressTimer = setInterval(tickProgress, 1000);
    }
    progressMessage = message;
    tickProgress();
  } else {
    stopProgress();
  }
  [
    'btn-generate',
    'btn-blank',
    'btn-demo',
    'btn-export',
    'btn-print',
    'btn-save-json',
    'btn-new',
  ].forEach((id) => {
    const button = document.getElementById(id);
    if (!button) return;
    button.disabled = busy;
    if (busy && id === 'btn-generate') {
      if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
      button.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span> ' + button.dataset.originalText;
    } else if (!busy && button.dataset.originalText) {
      button.textContent = button.dataset.originalText;
      delete button.dataset.originalText;
    }
  });
  syncKitAddButtons();
  if (!busy) updateToolbarState();
}

async function generatePlan() {
  if (state.busy) return;
  const preset = providerPreset(state.settings.provider);
  const key = state.apiKey.trim();
  if (!key) {
    toast(`Add your ${preset.keyLabel} first.`, 'error');
    $('#api-block').open = true;
    $('#api-key').focus();
    return;
  }
  const meta = collectMeta();
  if (!meta.topic.trim() && !meta.competency.trim() && !meta.bow.trim()) {
    toast('Add a topic, a learning competency, or a BOW entry first.', 'error');
    return;
  }

  const template = getTemplate(meta.template);
  const dayLabels = dayLabelsFor(meta.schedule);
  const quiz = Boolean(state.form.quiz);
  const quizLength = Number(state.form.quizLength) || 5;
  const wantSlides = Boolean(state.form.slides);
  const wantWorksheets = Boolean(state.form.worksheets);

  const schema = buildResponseSchema(template, dayLabels.length, { quiz, quizLength });
  const { system, prompt } = buildPrompt({
    meta,
    template,
    dayLabels,
    quiz,
    quizLength,
    slides: wantSlides,
    worksheets: wantWorksheets,
  });

  setBusy(true, `Generating your lesson plan with ${preset.label}… this can take a minute or two.`);
  try {
    const provider = createAIProvider({
      config: CONFIG,
      providerId: state.settings.provider,
      apiKey: key,
      model: currentModel(),
    });
    activeProvider = provider;
    const aiJson = await provider.generateJson({ system, prompt, schema });
    if (provider.model) {
      setModelForCurrent(provider.model);
      const modelEl = $('input[name="model"]');
      if (modelEl) modelEl.value = provider.model;
    }
    const ir = normalizeAI(aiJson, meta, template, dayLabels);
    const planIssues = validateIR(ir, null, {
      dayLabels,
      quizLength: quiz ? quizLength : 0,
    });
    setPlan(ir);

    if (wantSlides || wantWorksheets) {
      setBusy(true, 'Lesson plan ready. Generating the synchronized slides and worksheets…');
      try {
        const kitSchema = buildKitSchema({ dayLabels, slides: wantSlides, worksheets: wantWorksheets, quizLength });
        const kitPrompt = buildKitPrompt({ plan: ir, slides: wantSlides, worksheets: wantWorksheets });
        const kitJson = await provider.generateJson({
          system: kitPrompt.system,
          prompt: kitPrompt.prompt,
          schema: kitSchema,
        });
        let { slides, worksheets } = normalizeKit(kitJson, ir);
        let illustrated = 0;
        let illustrationsCancelled = false;
        if (state.design.aiIllustrations !== false && slides.length) {
          setBusy(true, 'Illustrating the slides…');
          try {
            const imageProviders = [];
            if (state.design.imageSource !== 'free' && provider.kind === 'gemini' && key)
              imageProviders.push(geminiImageProvider(provider));
            if (state.design.imageSource !== 'gemini') imageProviders.push(hfSpaceImageProvider());
            slides = await generateSlideImages({
              providers: imageProviders,
              plan: ir,
              slides,
              onProgress: ({ done, total }) =>
                setBusy(true, `Illustrating slide ${done} of ${total}…`),
            });
            illustrated = slides.filter((slide) => String(slide?.image || '').startsWith('data:')).length;
          } catch (illustrationError) {
            if (illustrationError?.code === 'cancelled') {
              // Keep the kit that was already generated, just without AI art.
              illustrationsCancelled = true;
            } else {
              console.warn('AI illustrations skipped:', illustrationError);
            }
          }
        }
        setExtras(slides, worksheets);

        const missing = worksheetSyncIssues(ir, worksheets);
        const issues = validateIR(ir, { slides, worksheets }, {
          dayLabels,
          worksheetCodes: wantWorksheets ? worksheetCodesFor(dayLabels.length) : [],
          quizLength: quiz ? quizLength : 0,
        });
        const artNote = illustrationsCancelled
          ? ' (illustrations cancelled, so the built-in art is used)'
          : state.design.aiIllustrations !== false && slides.length && !illustrated
            ? ' (AI illustrations were unavailable, so the built-in art is used)'
            : '';
        if (missing.length) {
          toast(
            `Generated, but the plan cites ${missing.join(', ')} with no matching worksheet. Check the Worksheets tab.`,
            'error',
            8000
          );
        } else if (issues.length) {
          toast(`Generated with review notes: ${issueSummary(issues)}`, 'info', 10000);
        } else {
          toast(`Lesson plan, slides, and worksheets are ready${artNote}.`, 'success', artNote ? 8000 : 4000);
        }
      } catch (kitError) {
        if (kitError?.code === 'cancelled') {
          const note = planIssues.length ? ` Review notes: ${issueSummary(planIssues)}` : '';
          toast(`Slides/worksheets generation cancelled. The lesson plan is still available.${note}`, 'info', 8000);
        } else {
          console.error(kitError);
          const note = planIssues.length ? ` Review notes: ${issueSummary(planIssues)}` : '';
          toast(
            `Lesson plan ready, but slides/worksheets failed: ${kitError.message}${note}`,
            'error',
            10000
          );
        }
      }
    } else if (planIssues.length) {
      toast(`Lesson plan ready with review notes: ${issueSummary(planIssues)}`, 'info', 10000);
    } else {
      toast('Lesson plan ready. Review and edit before exporting.', 'success');
    }
  } catch (error) {
    if (error?.code === 'cancelled') {
      toast('Generation cancelled.', 'info');
    } else {
      console.error(error);
      toast(error.message || 'Generation failed.', 'error', 7000);
    }
  } finally {
    activeProvider = null;
    setBusy(false);
  }
}

function isBlankPlan(ir) {
  if (!ir) return false;
  if (state.slides.length || state.worksheets.length) return false;
  if (ir.quiz?.items?.length) return false;
  return !String(ir.declaration || '').trim();
}

function blankPlanHasEdits(ir) {
  if (!ir || !Array.isArray(ir.sections)) return false;
  return ir.sections.some((section) =>
    (section.values || []).some((value) =>
      Array.isArray(value) ? value.some((item) => String(item || '').trim()) : Boolean(String(value || '').trim())
    )
  );
}

function syncBlankPlanToForm() {
  if (!isBlankPlan(state.ir)) return;
  const previousTemplate = state.ir.meta?.template;
  const previousSchedule = state.ir.meta?.schedule;
  const nextTemplate = state.form.template;
  const nextSchedule = state.form.schedule;
  if (previousTemplate === nextTemplate && previousSchedule === nextSchedule) return;

  if (blankPlanHasEdits(state.ir)) {
    const ok = window.confirm(
      'Switching template or schedule will rebuild the blank form and clear what you typed. Continue?'
    );
    if (!ok) {
      state.form.template = previousTemplate || nextTemplate;
      state.form.schedule = previousSchedule || nextSchedule;
      const templateEl = $('#template-select');
      const scheduleEl = $('#schedule-select');
      if (templateEl) templateEl.value = state.form.template;
      if (scheduleEl) scheduleEl.value = state.form.schedule;
      persistFormSoon();
      syncDependentFields();
      return;
    }
  }

  const meta = collectMeta();
  const template = getTemplate(meta.template);
  const dayLabels = dayLabelsFor(meta.schedule);
  setPlan(blankIR(meta, template, dayLabels));
}

function makeBlankForm() {
  const meta = collectMeta();
  const template = getTemplate(meta.template);
  const dayLabels = dayLabelsFor(meta.schedule);
  setPlan(blankIR(meta, template, dayLabels));
  setActiveTab('plan');
  toast('Blank form ready. Fill it in on screen or export it to Word.');
}

function updateApiStatus(kind) {
  const pill = $('#api-status');
  const note = $('#api-summary-note');
  const hasKey = Boolean(state.apiKey.trim());
  if (kind === 'ok') {
    pill.dataset.state = 'ok';
    pill.textContent = 'Connected';
    if (note) note.textContent = 'Connected';
    return;
  }
  if (kind === 'checking') {
    pill.dataset.state = 'checking';
    pill.textContent = 'Checking…';
    if (note) note.textContent = 'Checking…';
    return;
  }
  if (kind === 'error') {
    pill.dataset.state = 'error';
    pill.textContent = 'Key problem';
    if (note) note.textContent = 'Needs attention';
    return;
  }
  pill.dataset.state = hasKey ? 'saved' : 'missing';
  pill.textContent = hasKey ? 'Key saved' : 'No API key';
  if (note) note.textContent = hasKey ? 'Key saved' : 'Required to generate';
}

async function saveAndTestKey() {
  const preset = providerPreset(state.settings.provider);
  const key = $('#api-key').value.trim();
  if (!key) {
    toast(`Paste a ${preset.keyLabel} first.`, 'error');
    return;
  }
  state.apiKey = key;
  state.settings.rememberKey = $('#remember-key').checked;
  persist.key();
  persist.settings();

  updateApiStatus('checking');
  $('#api-message').textContent = 'Testing the key…';
  try {
    const client = createAIProvider({
      config: CONFIG,
      providerId: state.settings.provider,
      apiKey: key,
      model: currentModel(),
    });
    const models = await client.listModels();
    const model = await client.resolveModel();
    setModelForCurrent(model);
    const modelEl = $('input[name="model"]');
    if (modelEl) modelEl.value = model;
    updateApiStatus('ok');
    $('#api-message').textContent = `Connected. ${models.length} models available. Default model: ${model}`;
    toast(`${preset.label} connection works.`, 'success');
  } catch (error) {
    updateApiStatus('error');
    $('#api-message').textContent = error.message;
    toast(error.message, 'error', 7000);
  }
}

function clearKey() {
  state.apiKey = '';
  persist.clearKey();
  $('#api-key').value = '';
  $('#api-message').textContent = 'Key removed from this browser.';
  updateApiStatus();
  toast('API key cleared.');
}

async function doExport() {
  if (!state.ir) return;
  try {
    let filename;
    if (activeTab === 'slides' || activeTab === 'notebook') filename = await exportSlidesPptx(kit());
    else if (activeTab === 'worksheets') filename = await exportWorksheetsDocx(kit(), { paper: state.settings.paper });
    else filename = await exportDocx(state.ir, { paper: state.settings.paper, design: state.design });
    toast(`Downloaded ${filename}.`, 'success');
  } catch (error) {
    console.error(error);
    toast(error.message || 'Export failed.', 'error', 6000);
  }
}

function doPrint() {
  if (!state.ir || activeTab !== 'plan') return;
  printPlan(state.ir, { paper: state.settings.paper });
}

function backupPlan() {
  if (!state.ir) return;
  const stamp = new Date().toISOString().slice(0, 10);
  downloadText(`lpttx-backup-${stamp}.json`, JSON.stringify(exportAllData(), null, 2));
  toast('Backup downloaded.');
}

async function restorePlan(file) {
  try {
    const text = await readFileText(file);
    const data = JSON.parse(text);
    const payload = normalizeKitPayload(importAllData(data));
    fillInputsFromState();
    syncDependentFields();
    if (payload)
      setPlan(payload.plan, {
        slides: payload.slides,
        worksheets: payload.worksheets,
        design: payload.design,
      });
    toast('Backup restored.', 'success');
  } catch (error) {
    console.error(error);
    toast('Could not restore that file: ' + error.message, 'error', 6000);
  }
}

function newPlan() {
  if (state.ir && !window.confirm('Clear the current lesson kit?')) return;
  state.ir = null;
  state.slides = [];
  state.worksheets = [];
  clearDraft();
  $('#preview').replaceChildren();
  $('#slides-editor').replaceChildren();
  $('#worksheets-editor').replaceChildren();
  $('#empty-state').hidden = false;
  updateTabCounts();
  setActiveTab('plan');
}

function applyDemoToForm(demo) {
  const m = demo.meta;
  Object.assign(state.form, {
    gradeLevel: m.gradeLevel,
    trackStrand: m.trackStrand || '',
    subject: m.subject,
    language: m.language,
    template: m.template,
    schedule: m.schedule,
    quarter: m.quarter,
    week: m.week,
    topic: m.topic,
    competency: m.competency,
    context: m.context,
  });
  Object.assign(state.profile, {
    region: m.region,
    division: m.division,
    school: m.school,
    teacher: m.teacher,
    teacherPosition: m.teacherPosition,
    section: m.section,
    schoolYear: m.schoolYear,
    checkedBy: m.checkedBy,
    checkedByPosition: m.checkedByPosition,
    notedBy: m.notedBy,
    notedByPosition: m.notedByPosition,
  });
  persist.form();
  persist.profile();
  fillInputsFromState();
  syncDependentFields();
}

function loadDemo(key = 'ilaw-weekly') {
  const demo = DEMOS[key];
  if (!demo) {
    toast('No demo available.', 'error');
    return;
  }
  applyDemoToForm(demo);
  const meta = { ...collectMeta(), ...demo.meta };
  const template = getTemplate(meta.template);
  const dayLabels = dayLabelsFor(meta.schedule);
  const ir = normalizeAI(demo.ai, meta, template, dayLabels);
  const extras = demo.kit ? normalizeKit(demo.kit, ir) : { slides: [], worksheets: [] };
  setPlan(ir, { slides: extras.slides, worksheets: extras.worksheets });
  setActiveTab('plan');
  toast('Demo loaded. No API key needed.');
}

function bind() {
  $('#form-panel').addEventListener('input', onFormInput);
  $('#form-panel').addEventListener('change', onFormInput);
  $('#btn-save-key').addEventListener('click', saveAndTestKey);
  $('#btn-clear-key').addEventListener('click', clearKey);
  $('#btn-generate').addEventListener('click', generatePlan);
  $('#btn-cancel').addEventListener('click', () => {
    if (activeProvider) activeProvider.cancel();
  });
  $('#btn-blank').addEventListener('click', makeBlankForm);
  $('#btn-demo').addEventListener('click', () => loadDemo('ilaw-weekly'));
  $('#btn-export').addEventListener('click', doExport);
  $('#btn-print').addEventListener('click', doPrint);
  $('#bow-filter').addEventListener('input', syncBowPicker);
  $('#bow-curriculum').addEventListener('change', syncBowPicker);
  $('#bow-period').addEventListener('change', syncBowPicker);
  $('#bow-entry').addEventListener('change', applyBowEntry);
  $('#btn-save-json').addEventListener('click', backupPlan);
  $('#btn-new').addEventListener('click', newPlan);
  $$('.tab').forEach((tab) => tab.addEventListener('click', () => setActiveTab(tab.dataset.tab)));
  $('#file-restore').addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (file) await restorePlan(file);
  });
}

function init() {
  if (CONFIG.features.donations.enabled && CONFIG.features.donations.url) {
    const link = $('#donate-link');
    link.href = CONFIG.features.donations.url;
    link.hidden = false;
  }
  syncProviderUI();
  fillInputsFromState();
  syncDependentFields();
  bind();
  updateApiStatus();
  updateTabCounts();
  renderDesignPanel();
  setActiveTab('plan');

  const payload = normalizeKitPayload(loadDraft());
  if (payload)
    setPlan(payload.plan, {
      save: false,
      slides: payload.slides,
      worksheets: payload.worksheets,
      design: payload.design,
    });

  const demoKey = new URLSearchParams(window.location.search).get('demo');
  if (demoKey) loadDemo(demoKey);
}

init();
