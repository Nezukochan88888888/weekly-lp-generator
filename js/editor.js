/**
 * On-screen editable preview of the IR.
 * Every control writes back into the IR and notifies onChange.
 * Rendering uses DOM nodes + textContent only (AI text is never injected as HTML).
 */
import { el } from './utils.js';
import { DESIGN_THEMES, resolveDesign, slideLayoutFor } from './design.js';
import { illustrationForSubject, illustrationOptions, illustrationPreviewUri } from './illustrations.js';
import { SLIDE_LAYOUTS } from './ir.js';
import {
  canMoveSlide,
  moveSlideWithinDay,
  setSlideDay,
  slideDayJumpTargets,
  slideDayLabel,
  slideDaySections,
} from './kit-ops.js';

const SLIDE_LAYOUT_LABELS = {
  auto: 'Auto',
  bullets: 'Bullets',
  'bullets-image': 'Bullets + image',
  activity: 'Activity card',
  quote: 'Big quote',
  'big-idea': 'Big idea',
  vocabulary: 'Vocabulary cards',
  comparison: 'Two-column comparison',
  recap: 'Recap grid',
};

function editorAutosize(textarea) {
  textarea.style.height = 'auto';
  textarea.style.height = `${Math.max(textarea.scrollHeight + 2, 40)}px`;
}

function editorAutosizeAll(root) {
  root.querySelectorAll('textarea').forEach(editorAutosize);
}

function editorField(labelText, control) {
  const wrap = el('div', 'edit-field');
  const label = el('label', 'edit-field-label', labelText);
  wrap.append(label, control);
  return wrap;
}

function editorTextarea({ value, placeholder, className = 'cell-input', onChange }) {
  const ta = el('textarea', className);
  ta.value = value || '';
  if (placeholder) ta.placeholder = placeholder;
  ta.rows = 2;
  ta.addEventListener('input', () => {
    editorAutosize(ta);
    onChange(ta.value);
  });
  return ta;
}

function editorInput({ value, placeholder, onChange }) {
  const input = el('input', 'inline-input');
  input.type = 'text';
  input.value = value || '';
  if (placeholder) input.placeholder = placeholder;
  input.addEventListener('input', () => onChange(input.value));
  return input;
}

function editorSectionCell(ir, section, dayIndex, onChange, template) {
  const raw = section.values[dayIndex];
  const value = Array.isArray(raw) ? raw.join('\n') : raw || '';
  const def = template?.sections?.find((s) => s.id === section.id);
  const placeholder =
    section.kind === 'list' ? def?.hint || 'One item per line…' : def?.hint || 'Write here…';
  return editorTextarea({
    value,
    placeholder,
    onChange: (text) => {
      section.values[dayIndex] =
        section.kind === 'list'
          ? text
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)
          : text;
      onChange(ir);
    },
  });
}

function editorDocHeader(ir) {
  const header = el('header', 'doc-header');
  header.append(el('div', 'doc-kicker', 'Republic of the Philippines · Department of Education'));
  header.append(el('h2', 'doc-title', `${ir.meta.templateName || 'ILAW'} Lesson Plan`));
  if (ir.meta.topic) header.append(el('p', 'doc-subtitle', ir.meta.topic));

  const pairs = [
    ['Region', ir.meta.region],
    ['Division', ir.meta.division],
    ['School', ir.meta.school],
    ['Teacher', ir.meta.teacher],
    ['Grade & Section', [ir.meta.gradeLabel, ir.meta.section].filter(Boolean).join(' - ')],
    ['Subject', ir.meta.subject],
    ['Term / Quarter', ir.meta.quarter],
    ['Week', ir.meta.week],
    ['School Year', ir.meta.schoolYear],
  ].filter(([, value]) => value != null && String(value).trim() !== '');

  if (pairs.length) {
    const meta = el('table', 'meta-table');
    for (let i = 0; i < pairs.length; i += 3) {
      const tr = el('tr');
      for (let j = i; j < i + 3; j += 1) {
        const td = el('td');
        if (pairs[j]) {
          td.append(el('span', 'meta-label', `${pairs[j][0]}: `));
          td.append(document.createTextNode(String(pairs[j][1])));
        }
        tr.append(td);
      }
      meta.append(tr);
    }
    header.append(meta);
  }
  return header;
}

function editorMainTable(ir, { onChange, template }) {
  const table = el('table', 'plan-table');
  const weekly = ir.days.length > 1;

  if (weekly) {
    const thead = el('thead');
    const tr = el('tr');
    tr.append(el('th', 'corner-cell', ''));
    ir.days.forEach((day) => tr.append(el('th', 'day-head', day)));
    thead.append(tr);
    table.append(thead);
  }

  const tbody = el('tbody');
  ir.sections.forEach((section) => {
    const tr = el('tr');
    const th = el('th', 'row-label');
    th.append(el('span', 'row-label-text', section.label));
    tr.append(th);

    if (weekly && section.perDay) {
      section.values.forEach((_, dayIndex) => {
        const td = el('td', 'value-cell');
        td.append(editorSectionCell(ir, section, dayIndex, onChange, template));
        tr.append(td);
      });
    } else {
      const td = el('td', 'value-cell');
      if (weekly) td.colSpan = ir.days.length;
      td.append(editorSectionCell(ir, section, 0, onChange, template));
      tr.append(td);
    }
    tbody.append(tr);
  });
  table.append(tbody);
  return table;
}

function editorQuiz(ir, onChange) {
  const wrap = el('section', 'plan-section');
  wrap.append(el('h3', 'plan-section-title', `Formative Quiz (${ir.quiz.items.length} items)`));

  ir.quiz.items.forEach((item, index) => {
    const card = el('div', 'quiz-item');
    card.append(el('div', 'quiz-item-title', `Item ${index + 1}`));

    card.append(
      editorField(
        'Question',
        editorTextarea({
          value: item.question,
          placeholder: 'Question',
          onChange: (value) => {
            item.question = value;
            onChange(ir);
          },
        })
      )
    );
    card.append(
      editorField(
        'Choices (one per line)',
        editorTextarea({
          value: item.choices.join('\n'),
          placeholder: 'One choice per line',
          onChange: (value) => {
            item.choices = value
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean);
            onChange(ir);
          },
        })
      )
    );
    card.append(
      editorField(
        'Answer',
        editorInput({
          value: item.answer,
          placeholder: 'Correct choice',
          onChange: (value) => {
            item.answer = value;
            onChange(ir);
          },
        })
      )
    );
    card.append(
      editorField(
        'Explanation',
        editorTextarea({
          value: item.explanation,
          placeholder: 'Why the answer is correct',
          onChange: (value) => {
            item.explanation = value;
            onChange(ir);
          },
        })
      )
    );
    wrap.append(card);
  });

  return wrap;
}

function editorDeclaration(ir, onChange) {
  const wrap = el('section', 'plan-section');
  wrap.append(el('h3', 'plan-section-title', 'Declaration of AI Use'));
  wrap.append(
    editorTextarea({
      value: ir.declaration,
      className: 'block-input',
      placeholder: 'How AI was used and how the teacher validated it',
      onChange: (value) => {
        ir.declaration = value;
        onChange(ir);
      },
    })
  );
  return wrap;
}

function editorSignatures(ir, onChange) {
  const wrap = el('section', 'plan-section');
  const grid = el('div', 'signature-grid');
  const blocks = [
    ['preparedBy', 'Prepared by'],
    ['checkedBy', 'Checked by'],
    ['notedBy', 'Noted by'],
  ];
  blocks.forEach(([key, label]) => {
    const block = el('div', 'signature-block');
    block.append(el('div', 'signature-label', label));
    block.append(
      editorInput({
        value: ir.signatures[key].name,
        placeholder: 'Name',
        onChange: (value) => {
          ir.signatures[key].name = value;
          onChange(ir);
        },
      })
    );
    block.append(
      editorInput({
        value: ir.signatures[key].position,
        placeholder: 'Position',
        onChange: (value) => {
          ir.signatures[key].position = value;
          onChange(ir);
        },
      })
    );
    grid.append(block);
  });
  wrap.append(grid);
  return wrap;
}

export function renderPlan(container, ir, { onChange = () => {}, template = null } = {}) {
  container.replaceChildren();
  const doc = el('article', 'plan-doc');
  doc.append(editorDocHeader(ir));
  if (String(ir.declaration || '').trim()) {
    doc.append(
      el(
        'p',
        'doc-review-note',
        'Draft for review. Verify competency codes, curriculum alignment, and answer keys against your school’s official guide before submission.'
      )
    );
  }
  doc.append(editorMainTable(ir, { onChange, template }));
  if (ir.quiz.items.length) doc.append(editorQuiz(ir, onChange));
  doc.append(editorDeclaration(ir, onChange));
  doc.append(editorSignatures(ir, onChange));
  container.append(doc);
  requestAnimationFrame(() => editorAutosizeAll(container));
}

function editorLines(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function editorSelect(options, value, onChange) {
  const select = el('select', 'inline-input');
  options.forEach(([optionValue, label]) => {
    const option = el('option', null, label);
    option.value = optionValue;
    select.append(option);
  });
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

function editorRemoveButton(onClick) {
  const button = el('button', 'btn ghost small', 'Remove');
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

/** Editable slide deck outline grouped by day with collapsible cards. */
function createExpandCollapseBtn(list, selector) {
  const btn = el('button', 'btn small ghost kit-toggle-all', 'Expand all');
  btn.type = 'button';
  const syncLabel = () => {
    const cards = Array.from(list.querySelectorAll(selector));
    const allOpen = cards.length > 0 && cards.every((card) => card.open);
    btn.textContent = allOpen ? 'Collapse all' : 'Expand all';
  };
  btn.addEventListener('click', () => {
    const cards = Array.from(list.querySelectorAll(selector));
    const shouldOpen = cards.some((card) => !card.open);
    cards.forEach((card) => {
      card.open = shouldOpen;
    });
    syncLabel();
  });
  return btn;
}

export function renderSlidesEditor(
  container,
  slides,
  {
    days = [],
    subject = '',
    gradeLevel = '',
    design = null,
    onChange = () => {},
    onAddSlide = null,
    openIndex = 0,
  } = {}
) {
  container.replaceChildren();
  const resolved = resolveDesign(design);
  const colors = resolved.theme.colors;
  const autoId = illustrationForSubject(subject, gradeLevel);
  const rerender = (nextOpenIndex = -1) =>
    renderSlidesEditor(container, slides, {
      days,
      subject,
      gradeLevel,
      design,
      onChange,
      onAddSlide,
      openIndex: nextOpenIndex,
    });
  const list = el('div', 'kit-list');

  const sections = slideDaySections(slides);
  const sectionStarts = new Map(sections.map((section) => [section.indices[0], section]));
  const jumpTargets = slideDayJumpTargets(slides);

  if (slides.length || onAddSlide) {
    const toolbar = el('div', 'kit-toolbar');
    const jumpGroup = el('div', 'kit-jump-group');
    jumpTargets.forEach(({ day: dayLabel, targetId }) => {
      const chip = el('button', 'kit-jump-link', dayLabel);
      chip.type = 'button';
      chip.dataset.dayTarget = targetId;
      chip.addEventListener('click', () => {
        const target = container.querySelector(`#${targetId}`);
        if (!target) return;
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      });
      jumpGroup.append(chip);
    });
    toolbar.append(jumpGroup);
    if (slides.length > 1) {
      toolbar.append(createExpandCollapseBtn(list, '.slide-card'));
    }
    if (onAddSlide) {
      const addBtn = el('button', 'btn small kit-add-btn', '+ Add slide');
      addBtn.type = 'button';
      addBtn.addEventListener('click', () => {
        const nextIndex = onAddSlide();
        if (typeof nextIndex === 'number') rerender(nextIndex);
      });
      toolbar.append(addBtn);
    }
    list.append(toolbar);
  }

  if (!slides.length) {
    list.append(
      el('p', 'kit-empty', 'No slides yet. Generate a plan with "Slide deck" checked, load the demo, or add a slide above.')
    );
  }

  slides.forEach((slide, index) => {
    const section = sectionStarts.get(index);
    if (section) {
      const heading = el('h3', 'kit-day-heading', section.day);
      heading.id = section.id;
      heading.dataset.day = section.day;
      list.append(heading);
    }

    const card = document.createElement('details');
    card.className = 'kit-card slide-card';
    if (index === openIndex) card.open = true;

    const summary = el('summary', 'slide-card-summary');
    const meta = el('div', 'slide-card-meta');
    meta.append(el('span', 'kit-badge', `Slide ${index + 1}`));
    const summaryTitle = el('span', 'slide-card-title', slide.title || 'Untitled slide');
    const summaryType = el('span', 'slide-card-type', slide.type === 'divider' ? 'Divider' : 'Content');
    meta.append(summaryTitle, summaryType);

    const actions = el('div', 'slide-card-actions');
    const upBtn = el('button', 'btn ghost small', '↑');
    upBtn.type = 'button';
    upBtn.title = 'Move slide up';
    upBtn.setAttribute('aria-label', `Move slide ${index + 1} up`);
    upBtn.disabled = !canMoveSlide(slides, index, -1);
    upBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!moveSlideWithinDay(slides, index, -1)) return;
      onChange();
      rerender(index - 1);
    });
    const downBtn = el('button', 'btn ghost small', '↓');
    downBtn.type = 'button';
    downBtn.title = 'Move slide down';
    downBtn.setAttribute('aria-label', `Move slide ${index + 1} down`);
    downBtn.disabled = !canMoveSlide(slides, index, 1);
    downBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!moveSlideWithinDay(slides, index, 1)) return;
      onChange();
      rerender(index + 1);
    });
    const removeBtn = editorRemoveButton((event) => {
      event.preventDefault();
      event.stopPropagation();
      slides.splice(index, 1);
      onChange();
      rerender(-1);
    });
    actions.append(upBtn, downBtn, removeBtn, el('span', 'slide-card-chevron', '▾'));
    summary.append(meta, actions);
    card.append(summary);

    const body = el('div', 'slide-card-body');
    const dayOptions = (days.length ? days : [slide.day]).map((day) => [day, day]);
    const metaRow = el('div', 'grid-2');
    metaRow.append(
      editorField(
        'Day',
        editorSelect(dayOptions, slide.day, (value) => {
          const nextIndex = setSlideDay(slides, index, value);
          onChange();
          rerender(nextIndex);
        })
      ),
      editorField(
        'Type',
        editorSelect(
          [
            ['content', 'Content'],
            ['divider', 'Day divider'],
          ],
          slide.type,
          (value) => {
            slide.type = value;
            summaryType.textContent = value === 'divider' ? 'Divider' : 'Content';
            onChange();
          }
        )
      )
    );
    body.append(metaRow);
    body.append(
      editorField(
        'Title',
        editorInput({
          value: slide.title,
          placeholder: 'Slide title',
          onChange: (value) => {
            slide.title = value;
            summaryTitle.textContent = value.trim() || 'Untitled slide';
            onChange();
          },
        })
      )
    );

    const customImage = String(slide.image || '').startsWith('data:');
    const pickerId = slide.image && !customImage ? slide.image : autoId;
    const thumb = el('div', 'slide-thumb');
    const thumbImg = document.createElement('img');
    thumbImg.alt = '';
    thumbImg.src = customImage ? slide.image : illustrationPreviewUri(pickerId, colors);
    thumb.append(thumbImg);
    body.append(thumb);

    const visualRow = el('div', 'grid-2');
    visualRow.append(
      editorField(
        'Illustration',
        editorSelect(
          [['auto', `Auto (${autoId})`], ...illustrationOptions()],
          slide.image && !customImage ? slide.image : 'auto',
          (value) => {
            slide.image = value === 'auto' ? '' : value;
            thumbImg.src = illustrationPreviewUri(slide.image || autoId, colors);
            onChange();
          }
        )
      ),
      editorField(
        'Layout',
        editorSelect(
          SLIDE_LAYOUTS.map((layout) => [layout, SLIDE_LAYOUT_LABELS[layout] || layout]),
          slide.layout || 'auto',
          (value) => {
            slide.layout = value;
            onChange();
          }
        )
      )
    );
    body.append(visualRow);
    if (customImage) {
      const clear = el('button', 'btn ghost small', 'Remove custom image');
      clear.type = 'button';
      clear.addEventListener('click', () => {
        slide.image = '';
        onChange();
        rerender(index);
      });
      body.append(clear);
    }

    body.append(
      editorField(
        'Bullets (one per line)',
        editorTextarea({
          value: slide.bullets.join('\n'),
          placeholder: 'Short, student-readable bullets',
          onChange: (value) => {
            slide.bullets = editorLines(value);
            onChange();
          },
        })
      )
    );
    body.append(
      editorField(
        'Speaker notes',
        editorTextarea({
          value: slide.notes,
          placeholder: 'Teacher script, guide questions, answer keys',
          onChange: (value) => {
            slide.notes = value;
            onChange();
          },
        })
      )
    );
    body.append(
      editorField(
        'Worksheet code',
        editorInput({
          value: slide.worksheetCode,
          placeholder: 'WS-1 (optional)',
          onChange: (value) => {
            slide.worksheetCode = value;
            onChange();
          },
        })
      )
    );
    card.append(body);
    list.append(card);
  });

  container.append(list);
}

/** Editable worksheets with answer keys and live plan sync status. */
export function renderWorksheetsEditor(
  container,
  worksheets,
  { onChange = () => {}, onAddWorksheet = null, missingWorksheets = [] } = {}
) {
  container.replaceChildren();
  const list = el('div', 'kit-list');

  if (worksheets.length || onAddWorksheet || missingWorksheets.length) {
    const toolbar = el('div', 'kit-toolbar');
    const statusWrap = el('div', 'kit-jump-group');
    if (missingWorksheets.length) {
      statusWrap.append(
        el(
          'p',
          'kit-sync-note',
          `Referenced in the lesson plan but missing here: ${missingWorksheets.join(', ')}.`
        )
      );
    }
    toolbar.append(statusWrap);
    if (worksheets.length > 1) {
      toolbar.append(createExpandCollapseBtn(list, '.worksheet-card'));
    }
    if (onAddWorksheet) {
      const addBtn = el('button', 'btn small kit-add-btn', '+ Add worksheet');
      addBtn.type = 'button';
      addBtn.addEventListener('click', () => {
        onAddWorksheet();
      });
      toolbar.append(addBtn);
    }
    list.append(toolbar);
  }

  if (!worksheets.length) {
    list.append(
      el(
        'p',
        'kit-empty',
        'No worksheets yet. Generate a plan with "Student worksheets" checked, load the demo, or add one above.'
      )
    );
  }

  worksheets.forEach((sheet, index) => {
    const card = el('div', 'kit-card worksheet-card');
    const head = el('div', 'kit-card-head');
    const badge = el('span', 'kit-badge', sheet.code || `Sheet ${index + 1}`);
    head.append(badge);
    head.append(
      editorRemoveButton(() => {
        worksheets.splice(index, 1);
        onChange({ refreshSync: true, rerender: true });
      })
    );
    card.append(head);

    card.append(
      editorField(
        'Code',
        editorInput({
          value: sheet.code,
          placeholder: 'WS-1',
          onChange: (value) => {
            sheet.code = value;
            badge.textContent = value.trim() || `Sheet ${index + 1}`;
            onChange({ refreshSync: true });
          },
        })
      )
    );
    card.append(
      editorField(
        'Title',
        editorInput({
          value: sheet.title,
          placeholder: 'Worksheet title',
          onChange: (value) => {
            sheet.title = value;
            onChange();
          },
        })
      )
    );
    card.append(
      editorField(
        'Directions',
        editorTextarea({
          value: sheet.directions,
          placeholder: 'What students should do',
          onChange: (value) => {
            sheet.directions = value;
            onChange();
          },
        })
      )
    );
    card.append(
      editorField(
        'Items (one per line)',
        editorTextarea({
          value: sheet.items.join('\n'),
          placeholder: 'Numbered items / questions / tasks',
          onChange: (value) => {
            sheet.items = editorLines(value);
            onChange();
          },
        })
      )
    );
    card.append(
      editorField(
        'Answer key (one per line)',
        editorTextarea({
          value: sheet.answerKey.join('\n'),
          placeholder: 'Answers in the same order as the items',
          onChange: (value) => {
            sheet.answerKey = editorLines(value);
            onChange();
          },
        })
      )
    );
    list.append(card);
  });

  container.append(list);
}

/** Theme, accent, illustration toggle and school logo controls. */
export function renderDesignEditor(
  container,
  design,
  { onChange = () => {}, onLogo = () => {}, onLogoRemove = () => {} } = {}
) {
  container.replaceChildren();
  const theme = resolveDesign(design).theme;
  const colors = theme.colors;
  const wrap = el('div', 'design-editor');

  // Live preview of the theme: a mini slide next to a mini document.
  const preview = el('div', 'design-preview');
  preview.style.background = colors.paper;
  preview.style.borderColor = colors.soft;
  const band = el('div', 'design-preview-band');
  band.style.background = colors.primary;
  const bandDot = el('span', 'design-preview-band-dot');
  bandDot.style.background = colors.accent;
  band.append(bandDot);
  const body = el('div', 'design-preview-body');
  const title = el('div', 'design-preview-title', 'Your lesson kit');
  title.style.color = colors.ink;
  title.style.fontFamily = `"${theme.headingFont}", Arial, sans-serif`;
  const sub = el('div', 'design-preview-sub', 'The Word plan and the PowerPoint share this look.');
  sub.style.color = colors.muted;
  const chips = el('div', 'design-preview-chips');
  const chip = el('span', 'design-preview-chip', 'Worksheet WS-1');
  chip.style.background = colors.soft;
  chip.style.color = colors.primary;
  const accentChip = el('span', 'design-preview-chip', 'Activity');
  accentChip.style.background = colors.accent;
  accentChip.style.color = colors.ink;
  chips.append(chip, accentChip);
  body.append(title, sub, chips);
  const art = document.createElement('img');
  art.className = 'design-preview-art';
  art.alt = '';
  art.src = illustrationPreviewUri(illustrationForSubject('', '3'), colors);
  preview.append(band, body, art);
  wrap.append(preview);

  wrap.append(el('h3', 'design-heading', 'Theme'));
  const grid = el('div', 'design-theme-grid');
  DESIGN_THEMES.forEach((entry) => {
    const card = el('button', `design-theme-card${entry.id === design.themeId ? ' is-active' : ''}`);
    card.type = 'button';
    const swatches = el('span', 'theme-swatches');
    ['primary', 'accent', 'soft', 'ink'].forEach((key) => {
      const swatch = el('span', 'theme-swatch');
      swatch.style.background = entry.colors[key];
      swatches.append(swatch);
    });
    card.append(swatches, el('span', 'theme-name', entry.name), el('span', 'theme-tagline', entry.tagline));
    card.addEventListener('click', () => onChange({ ...design, themeId: entry.id }));
    grid.append(card);
  });
  wrap.append(grid);

  wrap.append(el('h3', 'design-heading', 'PowerPoint style'));
  const deckStyleRow = el('div', 'deck-style-row');
  [
    ['storybook', 'Illustrated storybook', 'Large art, paper-like framing and balanced visual composition.'],
    ['full-bleed', 'Full-bleed illustrated', 'Edge-to-edge art with readable caption bands.'],
    ['clean', 'Clean editable', 'Minimal native shapes with maximum writing space.'],
  ].forEach(([value, label, detail]) => {
    const option = el('button', `deck-style-card${design.deckStyle === value ? ' is-active' : ''}`);
    option.type = 'button';
    option.append(el('strong', null, label), el('span', null, detail));
    option.addEventListener('click', () => onChange({ ...design, deckStyle: value }));
    deckStyleRow.append(option);
  });
  wrap.append(deckStyleRow);

  const pairRow = el('div', 'design-pair');

  const accentGroup = el('div', 'design-group');
  accentGroup.append(el('h3', 'design-heading', 'Accent color'));
  const accentRow = el('div', 'design-accent-row');
  const accentInput = document.createElement('input');
  accentInput.type = 'color';
  accentInput.setAttribute('aria-label', 'Accent color');
  accentInput.value = design.accent || colors.accent;
  accentInput.addEventListener('change', () => onChange({ ...design, accent: accentInput.value }));
  const accentClear = el('button', 'btn ghost small', 'Use theme color');
  accentClear.type = 'button';
  accentClear.disabled = !design.accent;
  accentClear.addEventListener('click', () => onChange({ ...design, accent: '' }));
  accentRow.append(accentInput, accentClear);
  accentGroup.append(accentRow);

  const brandGroup = el('div', 'design-group');
  brandGroup.append(el('h3', 'design-heading', 'School branding (optional)'));
  const logoRow = el('div', 'design-logo-row');
  if (design.logo) {
    const logo = document.createElement('img');
    logo.className = 'design-logo-preview';
    logo.alt = 'School logo';
    logo.src = design.logo;
    logoRow.append(logo);
  }
  const logoBtn = el('label', 'btn ghost small file-btn', design.logo ? 'Replace logo' : 'Upload logo');
  const logoInput = document.createElement('input');
  logoInput.type = 'file';
  logoInput.accept = 'image/*';
  logoInput.hidden = true;
  logoInput.addEventListener('change', () => {
    const file = logoInput.files && logoInput.files[0];
    logoInput.value = '';
    if (file) onLogo(file);
  });
  logoBtn.append(logoInput);
  logoRow.append(logoBtn);
  if (design.logo) {
    const remove = el('button', 'btn ghost small', 'Remove');
    remove.type = 'button';
    remove.addEventListener('click', onLogoRemove);
    logoRow.append(remove);
  }
  brandGroup.append(logoRow);

  pairRow.append(accentGroup, brandGroup);
  wrap.append(pairRow);

  wrap.append(el('h3', 'design-heading', 'Illustrations'));

  const check = el('label', 'check');
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = Boolean(design.illustrations.plan);
  checkbox.addEventListener('change', () =>
    onChange({ ...design, illustrations: { ...design.illustrations, plan: checkbox.checked } })
  );
  check.append(
    checkbox,
    el('span', null, 'Add illustrations to the Word lesson plan (the PowerPoint is always illustrated)')
  );
  wrap.append(check);

  const aiCheck = el('label', 'check');
  const aiCheckbox = document.createElement('input');
  aiCheckbox.type = 'checkbox';
  aiCheckbox.checked = design.aiIllustrations !== false;
  aiCheckbox.addEventListener('change', () =>
    onChange({ ...design, aiIllustrations: aiCheckbox.checked })
  );
  aiCheck.append(
    aiCheckbox,
    el(
      'span',
      null,
      'AI-generated slide illustrations (slower, uses image quota; kept for this session only)'
    )
  );
  wrap.append(aiCheck);

  const aiEnabled = design.aiIllustrations !== false;
  const sourceRow = el('div', `design-source-row${aiEnabled ? '' : ' is-disabled'}`);
  const sourceLabel = el('label', 'design-field-label', 'Image source');
  const sourceSelect = document.createElement('select');
  sourceSelect.id = 'design-image-source';
  sourceSelect.disabled = !aiEnabled;
  sourceLabel.htmlFor = sourceSelect.id;
  [
    ['gemini', 'Gemini image model (needs a Google Gemini key)'],
    ['auto', 'Gemini first, then free FLUX fallback (opt-in)'],
    ['free', 'Free FLUX space only (no key, shared compute)'],
  ].forEach(([value, label]) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    sourceSelect.append(option);
  });
  sourceSelect.value = design.imageSource || 'gemini';
  sourceSelect.addEventListener('change', () =>
    onChange({ ...design, imageSource: sourceSelect.value })
  );
  const sourceHint = el(
    'p',
    'hint',
    !aiEnabled
      ? 'Turn on AI-generated slide illustrations above to choose a provider.'
      : sourceSelect.value === 'gemini'
        ? 'Gemini illustrations need the Google Gemini provider selected; otherwise slides keep the built-in art.'
        : 'The FLUX option sends slide prompts to a public Hugging Face Space (shared compute, slower).'
  );
  sourceRow.append(sourceLabel, sourceSelect, sourceHint);
  wrap.append(sourceRow);

  container.append(wrap);
}
