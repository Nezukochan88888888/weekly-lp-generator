/**
 * Word (.docx) export + print, and PowerPoint (.pptx) export.
 *
 * The IR is rendered into a docx Document with one table for the plan body.
 * Weekly plans (5 day columns) are exported landscape; daily plans portrait.
 * Paper size is selectable (A4 default, plus Letter, Folio/Long, Legal).
 *
 * Both exporters read the same design object (theme + accent), so the printed
 * plan and the projected deck look like one kit. The deck is always
 * illustrated and gets a Fade transition on every slide.
 */
import { CONFIG, PAPER_TWIPS, PAPER_PRINT_MM } from './config.js';
import { slugify, downloadBlob } from './utils.js';
import { DEFAULT_DESIGN, plainHex, resolveDesign, slideLayoutFor } from './design.js';
import {
  dataUriToBytes,
  illustrationDataUri,
  illustrationForSubject,
  illustrationForSlide,
  illustrationSceneForSubject,
} from './illustrations.js';
import { addFadeTransitions } from './pptx-postprocess.js';

const DOCX_FONT = 'Arial';
const SLIDE_W = 10;
const SLIDE_H = 5.625;

function isStorybook(design) {
  return design?.deckStyle === 'storybook' || !design?.deckStyle;
}

function isFullBleed(design) {
  return design?.deckStyle === 'full-bleed';
}

function docxLib() {
  const lib = globalThis.docx;
  if (!lib) throw new Error('Word export is not available: the docx library failed to load.');
  return lib;
}

function docxParagraph(text = '', opts = {}) {
  const { Paragraph, TextRun } = docxLib();
  const run = new TextRun({
    text: String(text ?? ''),
    font: DOCX_FONT,
    size: opts.size ?? 20,
    ...(opts.bold ? { bold: true } : {}),
    ...(opts.italics ? { italics: true } : {}),
    ...(opts.underline ? { underline: {} } : {}),
    ...(opts.color ? { color: opts.color } : {}),
  });
  const options = { children: [run] };
  if (opts.alignment) options.alignment = opts.alignment;
  if (opts.spacing) options.spacing = opts.spacing;
  if (opts.bullet) options.bullet = opts.bullet;
  if (opts.indent) options.indent = opts.indent;
  if (opts.pageBreakBefore) options.pageBreakBefore = true;
  return new Paragraph(options);
}

function imageTypeFromDataUri(dataUri) {
  const match = /^data:image\/([a-z+]+);/i.exec(String(dataUri || ''));
  const type = match ? match[1].toLowerCase() : 'png';
  if (type === 'jpeg') return 'jpg';
  return ['png', 'jpg', 'gif', 'bmp'].includes(type) ? type : 'png';
}

function docxImageParagraph(data, { width, height, type = 'png', alignment } = {}) {
  const { Paragraph, ImageRun } = docxLib();
  const run = new ImageRun({
    data,
    transformation: { width: width ?? 40, height: height ?? 40 },
    type,
  });
  const options = { children: [run] };
  if (alignment) options.alignment = alignment;
  return new Paragraph(options);
}

function docxTextParagraphs(text, opts = {}) {
  const lines = String(text ?? '').split(/\r?\n/);
  const out = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    out.push(docxParagraph(trimmed, opts));
  }
  return out.length ? out : [docxParagraph('', opts)];
}

function docxListParagraphs(items, opts = {}) {
  const list = Array.isArray(items) ? items.filter((item) => String(item || '').trim()) : [];
  if (!list.length) return [docxParagraph('', opts)];
  return list.map((item) => docxParagraph(String(item), { ...opts, bullet: { level: 0 } }));
}

function docxCell(children, { columnSpan, shading, widthPercent, verticalAlign } = {}) {
  const { TableCell, WidthType, VerticalAlign } = docxLib();
  const options = {
    margins: { top: 40, bottom: 40, left: 60, right: 60 },
    children: children && children.length ? children : [docxParagraph('')],
  };
  if (columnSpan && columnSpan > 1) options.columnSpan = columnSpan;
  if (shading) options.shading = { type: 'clear', color: 'auto', fill: shading };
  if (widthPercent) options.width = { size: widthPercent, type: WidthType.PERCENTAGE };
  if (verticalAlign) options.verticalAlign = verticalAlign;
  return new TableCell(options);
}

function docxRow(cells) {
  const { TableRow } = docxLib();
  return new TableRow({ children: cells });
}

const TABLE_BORDERS = () => {
  const { BorderStyle } = docxLib();
  const side = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
  return {
    top: side,
    bottom: side,
    left: side,
    right: side,
    insideHorizontal: side,
    insideVertical: side,
  };
};

function docxBorderedTable(rows) {
  const { Table, WidthType } = docxLib();
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS(),
    rows,
  });
}

function docxBoderlessTable(rows) {
  const { Table, WidthType, BorderStyle } = docxLib();
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
    rows,
  });
}

function docxSectionContent(section, dayIndex) {
  const value = section.values[dayIndex];
  if (section.kind === 'list') return docxListParagraphs(Array.isArray(value) ? value : [value]);
  return docxTextParagraphs(value);
}

function docxHeaderTable(ir, AlignmentType, theme) {
  const labelColor = plainHex(theme.colors.primary);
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

  if (!pairs.length) return null;
  const rows = [];
  for (let i = 0; i < pairs.length; i += 3) {
    const cells = [];
    for (let j = i; j < i + 3; j += 1) {
      const pair = pairs[j];
      const cellChildren = [];
      if (pair) {
        cellChildren.push(
          docxParagraph(pair[0], { size: 16, bold: true, color: labelColor }),
          docxParagraph(String(pair[1]), { size: 18 })
        );
      }
      cells.push(docxCell(cellChildren, { widthPercent: 33 }));
    }
    rows.push(docxRow(cells));
  }
  return docxBoderlessTable(rows);
}

function docxPlanTable(ir, { AlignmentType, theme }) {
  const weekly = ir.days.length > 1;
  const rows = [];
  const headShading = plainHex(theme.colors.soft);
  const labelShading = 'F2F2F2';
  const primary = plainHex(theme.colors.primary);

  if (weekly) {
    const headCells = [docxCell([docxParagraph('', { size: 18 })], { shading: headShading })];
    ir.days.forEach((day) =>
      headCells.push(
        docxCell(
          [docxParagraph(day, { bold: true, size: 18, alignment: AlignmentType.CENTER, color: primary })],
          { shading: headShading }
        )
      )
    );
    rows.push(docxRow(headCells));
  }

  ir.sections.forEach((section) => {
    const label = docxCell(
      [docxParagraph(section.label, { bold: true, size: 18, color: primary })],
      { shading: labelShading, widthPercent: weekly ? 14 : 24 }
    );
    const cells = [label];
    if (weekly && section.perDay) {
      section.values.forEach((_, dayIndex) => {
        cells.push(docxCell(docxSectionContent(section, dayIndex)));
      });
    } else {
      cells.push(
        docxCell(docxSectionContent(section, 0), {
          columnSpan: weekly ? ir.days.length : undefined,
        })
      );
    }
    rows.push(docxRow(cells));
  });

  return docxBorderedTable(rows);
}

function docxQuizBlocks(ir, { AlignmentType, theme }) {
  if (!ir.quiz.items.length) return [];
  const primary = plainHex(theme.colors.primary);
  const blocks = [
    docxParagraph('', {}),
    docxParagraph('FORMATIVE QUIZ', { bold: true, size: 22, color: primary, spacing: { before: 200, after: 80 } }),
  ];
  ir.quiz.items.forEach((item, index) => {
    blocks.push(docxParagraph(`${index + 1}. ${item.question}`, { bold: true, spacing: { before: 100 } }));
    item.choices.forEach((choice, ci) => {
      blocks.push(docxParagraph(`${String.fromCharCode(65 + ci)}. ${choice}`, { indent: { left: 360 } }));
    });
  });
  blocks.push(docxParagraph('', {}));
  blocks.push(docxParagraph('ANSWER KEY', { bold: true, size: 20, spacing: { before: 120, after: 60 } }));
  ir.quiz.items.forEach((item, index) => {
    const explanation = item.explanation ? ` \u2014 ${item.explanation}` : '';
    blocks.push(docxParagraph(`${index + 1}. ${item.answer}${explanation}`, { size: 18 }));
  });
  return blocks;
}

function docxSignatureTable(ir, { AlignmentType }) {
  const columns = [
    ['Prepared by:', ir.signatures.preparedBy],
    ['Checked by:', ir.signatures.checkedBy],
    ['Noted by:', ir.signatures.notedBy],
  ];
  const cells = columns.map(([label, person]) =>
    docxCell([
      docxParagraph(label, { size: 18 }),
      docxParagraph(''),
      docxParagraph(''),
      docxParagraph(person.name || '\u00A0', { bold: true, size: 18, alignment: AlignmentType.CENTER }),
      docxParagraph(person.position || '\u00A0', { size: 18, alignment: AlignmentType.CENTER }),
    ])
  );
  return docxBoderlessTable([docxRow(cells)]);
}

/** A weekly matrix needs landscape; a single-day plan stays portrait. */
export function isLandscape(ir) {
  return Boolean(ir) && (ir.meta?.schedule === 'weekly' || ir.days.length > 1);
}

/**
 * @param {object} options
 * @param {string} [options.paper]
 * @param {object} [options.design] resolved design or raw design object
 * @param {{header?: string}} [options.images] pre-rasterized PNG data URIs
 */
export function buildLessonDocx(ir, { paper = CONFIG.export.paper, design = DEFAULT_DESIGN, images = {} } = {}) {
  if (!ir) throw new Error('There is no lesson plan to export yet.');
  const { Document, AlignmentType, PageOrientation } = docxLib();
  const resolved = resolveDesign(design);
  const theme = resolved.theme;
  const primary = plainHex(theme.colors.primary);

  const landscape = isLandscape(ir);
  const size = PAPER_TWIPS[paper] || PAPER_TWIPS.A4;

  const children = [];

  // One small header image: the plan illustration when enabled, else the logo.
  const headerImage = images.header || resolved.logo || '';
  if (headerImage) {
    try {
      const data = headerImage.startsWith('data:') ? dataUriToBytes(headerImage) : headerImage;
      children.push(
        docxImageParagraph(data, {
          width: 44,
          height: 44,
          type: headerImage.startsWith('data:') ? imageTypeFromDataUri(headerImage) : 'png',
          alignment: AlignmentType.CENTER,
        })
      );
    } catch (error) {
      console.warn('Header image skipped:', error);
    }
  }

  children.push(
    docxParagraph('Republic of the Philippines', { size: 18, alignment: AlignmentType.CENTER }),
    docxParagraph('Department of Education', { size: 20, bold: true, alignment: AlignmentType.CENTER }),
    docxParagraph(`${(ir.meta.templateName || 'ILAW').toUpperCase()} LESSON PLAN`, {
      size: 24,
      bold: true,
      color: primary,
      alignment: AlignmentType.CENTER,
      spacing: { before: 60 },
    })
  );
  if (ir.meta.topic) {
    children.push(
      docxParagraph(ir.meta.topic, {
        size: 20,
        italics: true,
        alignment: AlignmentType.CENTER,
        spacing: { after: 120 },
      })
    );
  }

  const headerTable = docxHeaderTable(ir, AlignmentType, theme);
  if (headerTable) {
    children.push(headerTable, docxParagraph('', {}));
  }

  children.push(docxPlanTable(ir, { AlignmentType, theme }));
  children.push(...docxQuizBlocks(ir, { AlignmentType, theme }));

  children.push(
    docxParagraph('', {}),
    docxParagraph('Declaration of AI Use', {
      bold: true,
      size: 20,
      color: primary,
      spacing: { before: 120, after: 40 },
    }),
    docxParagraph(ir.declaration || '', { size: 18 })
  );

  children.push(docxParagraph('', {}), docxSignatureTable(ir, { AlignmentType }));

  const doc = new Document({
    creator: CONFIG.appName,
    title: `${ir.meta.templateName || 'ILAW'} Lesson Plan`,
    description: ir.meta.topic || '',
    sections: [
      {
        properties: {
          page: {
            size: {
              width: size.width,
              height: size.height,
              orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: { top: 720, right: 720, bottom: 720, left: 720 },
          },
        },
        children,
      },
    ],
  });

  return doc;
}

async function planIllustrationImages(ir, design) {
  if (!design.illustrations.plan) return {};
  try {
    const id = illustrationForSubject(ir?.meta?.subject, ir?.meta?.gradeLevel);
    const header = await illustrationDataUri(id, design.theme.colors, { size: 256 });
    return { header };
  } catch (error) {
    console.warn('Plan illustration skipped:', error);
    return {};
  }
}

export async function exportDocx(ir, { paper = CONFIG.export.paper, design = DEFAULT_DESIGN } = {}) {
  const resolved = resolveDesign(design);
  const images = await planIllustrationImages(ir, resolved);
  const doc = buildLessonDocx(ir, { paper, design: resolved, images });
  const { Packer } = docxLib();
  const blob = await Packer.toBlob(doc);
  const filename = `${slugify(
    [ir.meta.templateName, ir.meta.week, ir.meta.subject, ir.meta.gradeLabel].filter(Boolean).join(' ')
  )}.docx`;
  downloadBlob(blob, filename);
  return filename;
}

export function printPlan(ir, { paper = CONFIG.export.paper } = {}) {
  const landscape = isLandscape(ir);
  const mm = PAPER_PRINT_MM[paper] || PAPER_PRINT_MM.A4;
  const width = landscape ? mm.height : mm.width;
  const height = landscape ? mm.width : mm.height;
  let style = document.getElementById('print-style');
  if (!style) {
    style = document.createElement('style');
    style.id = 'print-style';
    document.head.appendChild(style);
  }
  style.textContent = `@page { size: ${width}mm ${height}mm; margin: 10mm; }`;
  window.print();
}

/* ------------------------------------------------------------------ */
/* PowerPoint                                                          */
/* ------------------------------------------------------------------ */

const pptColor = (color, fallback = 'FFFFFF') => (color ? plainHex(color) : fallback);

/** Get accent color for a slide from the palette (if available) or fallback to theme accent. */
function getSlideAccent(colors, slide, slideIndex) {
  const palette = colors.accentPalette || [];
  if (palette.length === 0) return colors.accent;

  // Use worksheet code to determine color (WS-1 -> accent1, WS-2 -> accent2, etc.)
  if (slide.worksheetCode) {
    const match = slide.worksheetCode.match(/WS-(\d+)/i);
    if (match) {
      const idx = (parseInt(match[1], 10) - 1) % palette.length;
      return palette[idx];
    }
  }

  // Use slide index for divider/key slides
  if (slide.type === 'divider' || slide.type === 'content') {
    return palette[slideIndex % palette.length];
  }

  return colors.accent;
}

/** PptxGenJS image fit: crop to the box instead of stretching the picture. */
const cover = (w, h) => ({ type: 'cover', w, h });

async function slideImageData(slide, { autoId, colors, plan }) {
  const value = String(slide?.image || '');
  if (value.startsWith('data:')) return value;
  const id =
    value ||
    (plan
      ? illustrationForSlide({
          ...plan.meta,
          title: slide?.title,
          bullets: slide?.bullets,
        })
      : autoId);
  try {
    return await illustrationDataUri(id, colors, { size: 512 });
  } catch (error) {
    console.warn('Slide illustration skipped:', error);
    return '';
  }
}

/** 'Term: definition' (or an en dash / hyphen) -> { label, detail }. */
function splitLabelDetail(text) {
  const value = String(text || '').trim();
  const match = /^([^:\u2013\u2014-]{1,48})\s*[:\u2013\u2014-]\s*(.+)$/.exec(value);
  if (!match) return { label: '', detail: value };
  return { label: match[1].trim(), detail: match[2].trim() };
}

/** Vocabulary bullets -> [{ term, detail }] for the vocabulary layout. */
export function vocabularyEntries(bullets) {
  return (Array.isArray(bullets) ? bullets : []).slice(0, 6).map((bullet) => {
    const { label, detail } = splitLabelDetail(bullet);
    return label ? { term: label, detail } : { term: detail, detail: '' };
  });
}

/** Comparison bullets -> at most two [{ label, detail }] columns. */
export function comparisonColumns(bullets) {
  return (Array.isArray(bullets) ? bullets : []).slice(0, 2).map((bullet, index) => {
    const { label, detail } = splitLabelDetail(bullet);
    return { label: label || `Column ${index + 1}`, detail: label ? detail : String(bullet || '') };
  });
}

function addFooter(pptx, page, { theme, plan, number, total }) {
  const colors = theme.colors;
  page.addShape(pptx.ShapeType.line, {
    x: 0.55,
    y: 5.12,
    w: 8.9,
    h: 0,
    line: { color: pptColor(colors.soft), width: 1 },
  });
  page.addText([plan.meta.school, plan.meta.subject].filter(Boolean).join(' \u00B7 '), {
    x: 0.55,
    y: 5.16,
    w: 6,
    h: 0.25,
    fontSize: 9,
    color: pptColor(colors.muted),
    fontFace: theme.bodyFont,
  });
  page.addText(`${number} / ${total}`, {
    x: 9,
    y: 5.16,
    w: 0.5,
    h: 0.25,
    fontSize: 9,
    align: 'right',
    color: pptColor(colors.muted),
    fontFace: theme.bodyFont,
  });
}

function addStorybookFrame(pptx, page, { theme, subtle = false }) {
  const colors = theme.colors;
  const alpha = subtle ? 88 : 72;
  const paper = pptColor(colors.paper);
  const soft = pptColor(colors.soft);
  page.addShape(pptx.ShapeType.rect, {
    x: 0.24,
    y: 0.2,
    w: 9.52,
    h: 5.1,
    fill: { color: paper, transparency: subtle ? 94 : 4 },
    line: { color: soft, transparency: subtle ? 100 : 18, width: 0.8 },
  });
  if (!subtle) {
    for (let x = 0.75; x < 9.6; x += 0.62) {
      page.addShape(pptx.ShapeType.line, {
        x,
        y: 0.25,
        w: 0,
        h: 5,
        line: { color: soft, transparency: 82, width: 0.35 },
      });
    }
    for (let y = 0.7; y < 5.2; y += 0.62) {
      page.addShape(pptx.ShapeType.line, {
        x: 0.28,
        y,
        w: 9.44,
        h: 0,
        line: { color: soft, transparency: 82, width: 0.35 },
      });
    }
    // Editable washi-tape corners create the scrapbook feel without flattening
    // the slide into a single image.
    [
      [0.2, 0.24, -12, colors.accent],
      [8.88, 0.25, 12, colors.highlight],
      [0.18, 4.82, 10, colors.highlight],
      [8.82, 4.78, -12, colors.accent],
    ].forEach(([x, y, rotate, color]) => {
      page.addShape(pptx.ShapeType.rect, {
        x,
        y,
        w: 0.72,
        h: 0.18,
        rotate,
        fill: { color: pptColor(color), transparency: 18 },
        line: { color: pptColor(color), transparency: 100 },
      });
    });
  }
  page.addShape(pptx.ShapeType.ellipse, {
    x: -1.25, y: -1.2, w: 3.1, h: 3.1,
    fill: { color: pptColor(colors.accent), transparency: alpha },
    line: { color: pptColor(colors.accent), transparency: 100 },
  });
  page.addShape(pptx.ShapeType.ellipse, {
    x: 8.25, y: 3.75, w: 3.0, h: 3.0,
    fill: { color: pptColor(colors.highlight), transparency: alpha + 8 },
    line: { color: pptColor(colors.highlight), transparency: 100 },
  });
  page.addShape(pptx.ShapeType.line, {
    x: 0.42, y: 0.42, w: 9.15, h: 0,
    line: { color: pptColor(colors.accent), transparency: 25, width: 1.2, dashType: 'dash' },
  });
}

/* ------------------------------------------------------------------ */
/* Full-bleed compositions: AI art edge-to-edge, text on readable bands */
/* ------------------------------------------------------------------ */

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load the slide image.'));
    image.src = src;
  });
}

/**
 * Center-crops an image to the target aspect with a canvas, so full-bleed art
 * always fills the slide without stretching. PptxGenJS sizing is not reliable
 * for this, and the fill color keeps transparent art from turning black when
 * encoded as JPEG. Returns the input unchanged outside a browser.
 */
async function coverCrop(dataUri, width, height, fill = '#FFFFFF') {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return dataUri;
  try {
    const image = await loadImage(dataUri);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.fillStyle = fill;
    context.fillRect(0, 0, width, height);
    const scale = Math.max(width / image.width, height / image.height);
    const drawW = image.width * scale;
    const drawH = image.height * scale;
    context.drawImage(image, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
    return canvas.toDataURL('image/jpeg', 0.9);
  } catch (error) {
    console.warn('Image crop skipped:', error);
    return dataUri;
  }
}

async function addFullBleedImage(pptx, page, image, fill) {
  const fitted = await coverCrop(image, 1280, 720, fill);
  page.addImage({ data: fitted, x: 0, y: 0, w: SLIDE_W, h: SLIDE_H });
}

/** A translucent band/card so text is always readable over the art. */
function addBand(pptx, page, { x, y, w, h, color, transparency = 10, radius = 0.12 }) {
  page.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    fill: { color: pptColor(color), transparency },
    line: { color: pptColor(color), transparency: 100 },
    rectRadius: radius,
  });
}

/**
 * The no-AI-art look for full-bleed slides: a paper background with soft
 * blobs, confetti dots and one large illustration - far better than stretching
 * a small icon across the whole slide.
 */
function addPaperScene(pptx, page, { theme, icon, anchor = 'right' }) {
  const colors = theme.colors;
  page.background = { color: pptColor(colors.paper) };
  const blobX = anchor === 'right' ? 5.55 : 5.95;
  page.addShape(pptx.ShapeType.ellipse, {
    x: blobX,
    y: 0.35,
    w: 4.5,
    h: 4.5,
    fill: { color: pptColor(colors.soft), transparency: 28 },
    line: { color: pptColor(colors.soft), transparency: 100 },
  });
  page.addShape(pptx.ShapeType.ellipse, {
    x: -1.15,
    y: 4.15,
    w: 2.7,
    h: 2.7,
    fill: { color: pptColor(colors.accent), transparency: 76 },
    line: { color: pptColor(colors.accent), transparency: 100 },
  });
  const confetti = [
    [0.85, 0.65, 'accent'],
    [1.35, 1.2, 'highlight'],
    [8.75, 0.5, 'accent'],
    [9.2, 1.05, 'highlight'],
    [8.6, 4.35, 'accent'],
    [0.55, 3.55, 'highlight'],
  ];
  confetti.forEach(([x, y, key]) => {
    page.addShape(pptx.ShapeType.ellipse, {
      x,
      y,
      w: 0.09,
      h: 0.09,
      fill: { color: pptColor(colors[key]), transparency: 15 },
      line: { color: pptColor(colors[key]), transparency: 15 },
    });
  });
  if (icon) {
    page.addImage({
      data: icon,
      x: anchor === 'right' ? 5.95 : 6.2,
      y: 1.0,
      w: 3.5,
      h: 3.5,
      sizing: { type: 'contain', w: 3.5, h: 3.5 },
    });
  }
}

async function addFullBleedTitleSlide(pptx, { plan, design, hero, aiArt = true }) {
  const theme = design.theme;
  const colors = theme.colors;
  const page = pptx.addSlide();
  if (aiArt) await addFullBleedImage(pptx, page, hero, colors.paper);
  else addPaperScene(pptx, page, { theme, icon: hero });
  addBand(pptx, page, {
    x: 0.55,
    y: 3.1,
    w: 6.95,
    h: 2.15,
    color: aiArt ? colors.paper : colors.soft,
    transparency: aiArt ? 5 : 30,
  });
  page.addShape(pptx.ShapeType.rect, {
    x: 0.8,
    y: 3.3,
    w: 1.0,
    h: 0.06,
    fill: { color: pptColor(colors.accent) },
    line: { color: pptColor(colors.accent) },
  });
  page.addText('Department of Education \u00B7 Philippines', {
    x: 0.8,
    y: 3.42,
    w: 6.4,
    h: 0.28,
    fontSize: 10,
    bold: true,
    charSpacing: 1,
    color: pptColor(colors.muted),
    fontFace: theme.bodyFont,
  });
  page.addText(plan.meta.topic || 'Lesson', {
    x: 0.8,
    y: 3.68,
    w: 6.45,
    h: 0.8,
    fontSize: 30,
    bold: true,
    color: pptColor(colors.ink),
    fontFace: theme.headingFont,
    valign: 'mid',
    fit: 'shrink',
  });
  page.addText([plan.meta.gradeLabel, plan.meta.subject, plan.meta.week].filter(Boolean).join(' \u00B7 '), {
    x: 0.8,
    y: 4.52,
    w: 6.4,
    h: 0.3,
    fontSize: 13,
    bold: true,
    color: pptColor(colors.primary),
    fontFace: theme.bodyFont,
  });
  page.addText([plan.meta.teacher, plan.meta.school].filter(Boolean).join(' \u00B7 ') || CONFIG.appName, {
    x: 0.8,
    y: 4.82,
    w: 6.4,
    h: 0.3,
    fontSize: 10,
    color: pptColor(colors.muted),
    fontFace: theme.bodyFont,
  });
}

async function addFullBleedDividerSlide(pptx, page, slide, { design, plan, image, aiArt = true, slideIndex = 0 }) {
  const theme = design.theme;
  const colors = theme.colors;
  const slideAccent = getSlideAccent(colors, slide, slideIndex);
  if (aiArt) await addFullBleedImage(pptx, page, image, colors.paper);
  else addPaperScene(pptx, page, { theme, icon: image });
  page.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 4.0,
    w: SLIDE_W,
    h: 1.625,
    fill: { color: pptColor(colors.primary), transparency: 12 },
    line: { color: pptColor(colors.primary), transparency: 100 },
  });
  page.addText(String(slide.day || '').toUpperCase(), {
    x: 0.6,
    y: 4.1,
    w: 5,
    h: 0.32,
    fontSize: 13,
    bold: true,
    charSpacing: 3,
    color: pptColor(slideAccent),
    fontFace: theme.bodyFont,
  });
  page.addText(slide.title, {
    x: 0.6,
    y: 4.4,
    w: 8.8,
    h: 0.75,
    fontSize: 32,
    bold: true,
    color: 'FFFFFF',
    fontFace: theme.headingFont,
    fit: 'shrink',
    valign: 'mid',
  });
  const days = Array.isArray(plan?.days) ? plan.days : [];
  const dayIndex = days.indexOf(slide.day);
  if (dayIndex >= 0 && days.length > 1) {
    for (let index = 0; index < days.length; index += 1) {
      const active = index === dayIndex;
      page.addShape(pptx.ShapeType.ellipse, {
        x: 0.62 + index * 0.28,
        y: 5.2,
        w: 0.12,
        h: 0.12,
        fill: { color: pptColor(active ? slideAccent : colors.paper), transparency: active ? 0 : 55 },
        line: { color: pptColor(slideAccent), transparency: active ? 0 : 55 },
      });
    }
  }
}

async function addFullBleedContentSlide(pptx, page, slide, { design, number, total, layout, image, aiArt = true }) {
  const theme = design.theme;
  const colors = theme.colors;
  if (aiArt) await addFullBleedImage(pptx, page, image, colors.paper);
  else addPaperScene(pptx, page, { theme, icon: image });

  if (layout === 'big-idea' || layout === 'quote') {
    addBand(pptx, page, {
      x: 1.1,
      y: 1.35,
      w: 7.8,
      h: 2.9,
      color: colors.primary,
      transparency: layout === 'quote' ? 22 : 18,
    });
    page.addText(slide.title, {
      x: 1.35,
      y: 1.55,
      w: 7.3,
      h: 1.9,
      fontSize: layout === 'quote' ? 28 : 30,
      bold: true,
      color: 'FFFFFF',
      fontFace: theme.headingFont,
      align: 'center',
      valign: 'mid',
      fit: 'shrink',
    });
    if (slide.bullets.length) {
      page.addText(slide.bullets.slice(0, 2).join('\n'), {
        x: 1.6,
        y: 3.5,
        w: 6.8,
        h: 0.6,
        fontSize: 14,
        color: pptColor(colors.accent),
        fontFace: theme.bodyFont,
        align: 'center',
      });
    }
    return;
  }

  const bullets = slide.bullets || [];
  const bandH = Math.min(2.15, Math.max(1.35, 0.62 + bullets.length * 0.3));
  const bandY = SLIDE_H - bandH - 0.3;
  addBand(pptx, page, {
    x: 0.5,
    y: bandY,
    w: 9,
    h: bandH,
    color: aiArt ? colors.paper : colors.soft,
    transparency: aiArt ? 5 : 30,
  });
  page.addText(slide.title, {
    x: 0.78,
    y: bandY + 0.12,
    w: 7.6,
    h: 0.45,
    fontSize: 22,
    bold: true,
    color: pptColor(colors.primary),
    fontFace: theme.headingFont,
    fit: 'shrink',
    valign: 'mid',
  });
  page.addText(`${number} / ${total}`, {
    x: 8.9,
    y: bandY + 0.18,
    w: 0.4,
    h: 0.25,
    fontSize: 8,
    align: 'right',
    color: pptColor(colors.muted),
    fontFace: theme.bodyFont,
  });
  if (slide.worksheetCode) {
    page.addShape(pptx.ShapeType.roundRect, {
      x: 7.55,
      y: 0.3,
      w: 2.0,
      h: 0.34,
      fill: { color: pptColor(colors.accent) },
      line: { color: pptColor(colors.accent) },
      rectRadius: 0.17,
    });
    page.addText(`Worksheet: ${slide.worksheetCode}`, {
      x: 7.6,
      y: 0.35,
      w: 1.9,
      h: 0.24,
      fontSize: 10,
      bold: true,
      color: pptColor(colors.ink),
      fontFace: theme.bodyFont,
    });
  }
  if (bullets.length) {
    page.addText(
      bullets.map((bullet) => ({ text: bullet, options: { bullet: true, breakLine: true } })),
      {
        x: 0.82,
        y: bandY + 0.58,
        w: 8.3,
        h: bandH - 0.68,
        fontSize: 14,
        color: pptColor(colors.ink),
        fontFace: theme.bodyFont,
        lineSpacingMultiple: 1.1,
        fit: 'shrink',
      }
    );
  }
}

async function addTitleSlide(pptx, { plan, design, autoId, heroOverride = '' }) {
  const theme = design.theme;
  const colors = theme.colors;
  if (isFullBleed(design)) {
    const hero = heroOverride || (await slideImageData({ image: autoId }, { autoId, colors }));
    if (hero) {
      await addFullBleedTitleSlide(pptx, { plan, design, hero, aiArt: Boolean(heroOverride) });
      return;
    }
  }
  const page = pptx.addSlide();
  page.background = { color: pptColor(colors.paper) };
  if (isStorybook(design)) addStorybookFrame(pptx, page, { theme });
  page.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: SLIDE_W,
    h: 0.28,
    fill: { color: pptColor(colors.primary) },
    line: { color: pptColor(colors.primary) },
  });
  page.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: SLIDE_H - 0.18,
    w: SLIDE_W,
    h: 0.18,
    fill: { color: pptColor(colors.accent) },
    line: { color: pptColor(colors.accent) },
  });
  page.addText('Department of Education \u00B7 Philippines', {
    x: 0.6,
    y: 0.55,
    w: 6,
    h: 0.3,
    fontSize: 11,
    bold: true,
    charSpacing: 1,
    color: pptColor(colors.muted),
    fontFace: theme.bodyFont,
  });
  page.addText(plan.meta.topic || 'Lesson', {
    x: 0.6,
    y: 1.3,
    w: 5.5,
    h: 1.65,
    fontSize: 32,
    bold: true,
    color: pptColor(colors.ink),
    fontFace: theme.headingFont,
    valign: 'mid',
    fit: 'shrink',
  });
  page.addText([plan.meta.gradeLabel, plan.meta.subject, plan.meta.week].filter(Boolean).join(' \u00B7 '), {
    x: 0.6,
    y: 3.05,
    w: 5.5,
    h: 0.4,
    fontSize: 16,
    bold: true,
    color: pptColor(colors.primary),
    fontFace: theme.bodyFont,
  });
  page.addText([plan.meta.teacher, plan.meta.school].filter(Boolean).join(' \u00B7 ') || CONFIG.appName, {
    x: 0.6,
    y: 3.5,
    w: 5.5,
    h: 0.4,
    fontSize: 12,
    color: pptColor(colors.muted),
    fontFace: theme.bodyFont,
  });
  if (design.logo) {
    try {
      page.addImage({ data: design.logo, x: 0.6, y: 4.35, w: 0.65, h: 0.65, sizing: { type: 'contain', w: 0.65, h: 0.65 } });
    } catch (error) {
      console.warn('Logo skipped:', error);
    }
  }
  const hero = await slideImageData({ image: autoId }, { autoId, colors });
  if (hero) {
    const size = isStorybook(design) ? 3.65 : 3.2;
    if (isStorybook(design)) {
      page.addShape(pptx.ShapeType.roundRect, {
        x: 5.78,
        y: 0.68,
        w: 4.08,
        h: 4.12,
        fill: { color: 'FFFFFF', transparency: 0 },
        line: { color: pptColor(colors.soft), width: 1.2 },
        shadow: { type: 'outer', color: '777777', opacity: 0.18, blur: 2, angle: 45, distance: 1 },
        rectRadius: 0.08,
      });
    }
    page.addImage({ data: hero, x: isStorybook(design) ? 6.05 : 6.35, y: 0.95, w: size, h: size, sizing: cover(size, size) });
  }
}

async function addDividerSlide(pptx, page, slide, { design, autoId, plan, slideIndex = 0 }) {
  const theme = design.theme;
  const colors = theme.colors;
  const slideAccent = getSlideAccent(colors, slide, slideIndex);
  page.background = { color: pptColor(colors.primary) };
  if (isStorybook(design)) addStorybookFrame(pptx, page, { theme, subtle: true });
  page.addShape(pptx.ShapeType.ellipse, {
    x: 6.15,
    y: 0.95,
    w: 3.4,
    h: 3.4,
    fill: { color: pptColor(colors.paper), transparency: 14 },
    line: { color: pptColor(colors.primary), transparency: 100 },
  });
  const image = await slideImageData(slide, { autoId, colors, plan });
  if (image) {
    const size = isStorybook(design) ? 3.15 : 2.7;
    if (isStorybook(design)) {
      page.addShape(pptx.ShapeType.ellipse, {
        x: 6.02,
        y: 0.82,
        w: 3.66,
        h: 3.66,
        fill: { color: 'FFFFFF', transparency: 0 },
        line: { color: pptColor(colors.soft), width: 1.1 },
      });
    }
    page.addImage({ data: image, x: isStorybook(design) ? 6.25 : 6.5, y: 1.1, w: size, h: size, sizing: cover(size, size) });
  }
  page.addText(String(slide.day || '').toUpperCase(), {
    x: 0.6,
    y: 1.4,
    w: 5.2,
    h: 0.4,
    fontSize: 15,
    bold: true,
    charSpacing: 3,
    color: pptColor(slideAccent),
    fontFace: theme.bodyFont,
  });
  page.addText(slide.title, {
    x: 0.6,
    y: 1.95,
    w: 5.3,
    h: 1.4,
    fontSize: 32,
    bold: true,
    color: 'FFFFFF',
    fontFace: theme.headingFont,
    valign: 'mid',
    fit: 'shrink',
  });
  page.addShape(pptx.ShapeType.rect, {
    x: 0.62,
    y: 3.5,
    w: 1.1,
    h: 0.07,
    fill: { color: pptColor(slideAccent) },
    line: { color: pptColor(slideAccent) },
  });

  const days = Array.isArray(plan?.days) ? plan.days : [];
  const dayIndex = days.indexOf(slide.day);
  if (dayIndex >= 0 && days.length > 1) {
    for (let index = 0; index < days.length; index += 1) {
      const active = index === dayIndex;
      page.addShape(pptx.ShapeType.ellipse, {
        x: 0.62 + index * 0.28,
        y: 4.85,
        w: 0.12,
        h: 0.12,
        fill: { color: pptColor(active ? slideAccent : colors.paper), transparency: active ? 0 : 55 },
        line: { color: pptColor(slideAccent), transparency: active ? 0 : 55 },
      });
    }
  }
}

function addContentHeader(pptx, page, slide, { theme, colors, storybook = false, slideAccent }) {
  if (storybook) addStorybookFrame(pptx, page, { theme, subtle: true });
  page.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 0.16,
    h: storybook ? 0.16 : SLIDE_H,
    fill: { color: pptColor(colors.primary) },
    line: { color: pptColor(colors.primary) },
  });
  page.addText(slide.title, {
    x: storybook ? 0.65 : 0.5,
    y: storybook ? 0.3 : 0.22,
    w: 8.9,
    h: 0.7,
    fontSize: storybook ? 27 : 24,
    bold: true,
    color: pptColor(colors.primary),
    fontFace: theme.headingFont,
    valign: 'mid',
    fit: 'shrink',
  });
  const accent = slideAccent || colors.accent;
  page.addShape(pptx.ShapeType.rect, {
    x: storybook ? 0.65 : 0.52,
    y: storybook ? 1.02 : 0.95,
    w: storybook ? 1.15 : 0.85,
    h: 0.05,
    fill: { color: pptColor(accent) },
    line: { color: pptColor(accent) },
  });
}

function addWorksheetPill(pptx, page, slide, { theme, colors, slideAccent }) {
  if (!slide.worksheetCode) return;
  const accent = slideAccent || colors.accent;
  page.addShape(pptx.ShapeType.roundRect, {
    x: 0.55,
    y: 4.66,
    w: 2.6,
    h: 0.36,
    fill: { color: pptColor(accent) },
    line: { color: pptColor(accent) },
    rectRadius: 0.18,
  });
  page.addText(`Worksheet: ${slide.worksheetCode}`, {
    x: 0.6,
    y: 4.7,
    w: 2.5,
    h: 0.28,
    fontSize: 11,
    bold: true,
    color: pptColor(colors.ink),
    fontFace: theme.bodyFont,
  });
}

/** One memorable statement on a full-color slide. */
function addBigIdeaSlide(pptx, page, slide, { theme, colors, image }) {
  page.background = { color: pptColor(colors.primary) };
  page.addShape(pptx.ShapeType.ellipse, {
    x: 7.3,
    y: -1.4,
    w: 4.4,
    h: 4.4,
    fill: { color: pptColor(colors.accent), transparency: 75 },
    line: { color: pptColor(colors.primary), transparency: 100 },
  });
  page.addShape(pptx.ShapeType.ellipse, {
    x: -1.6,
    y: 4.0,
    w: 3.4,
    h: 3.4,
    fill: { color: pptColor(colors.accent), transparency: 84 },
    line: { color: pptColor(colors.primary), transparency: 100 },
  });
  page.addText('\u201C', {
    x: 0.7,
    y: 0.35,
    w: 1.4,
    h: 1.0,
    fontSize: 72,
    bold: true,
    color: pptColor(colors.accent),
    fontFace: theme.headingFont,
  });
  page.addText(slide.title, {
    x: 0.8,
    y: 1.25,
    w: 8.4,
    h: 2.2,
    fontSize: 34,
    bold: true,
    color: 'FFFFFF',
    fontFace: theme.headingFont,
    align: 'center',
    valign: 'mid',
    fit: 'shrink',
  });
  if (slide.bullets.length) {
    page.addText(slide.bullets.slice(0, 2).join('\n'), {
      x: 1.7,
      y: 3.6,
      w: 6.6,
      h: 0.95,
      fontSize: 16,
      color: pptColor(colors.accent),
      fontFace: theme.bodyFont,
      align: 'center',
    });
  }
  if (image) page.addImage({ data: image, x: 8.15, y: 4.15, w: 1.25, h: 1.25, sizing: cover(1.25, 1.25) });
}

/** Term/definition cards parsed from bullets like "Term: definition". */
function addVocabularySlide(pptx, page, slide, { theme, colors, plan, number, total, storybook = false }) {
  page.background = { color: pptColor(colors.paper) };
  addContentHeader(pptx, page, slide, { theme, colors, storybook });
  const entries = vocabularyEntries(slide.bullets);
  const columns = entries.length > 3 ? 2 : 1;
  const rows = Math.max(1, Math.ceil(entries.length / columns));
  const cardW = columns === 2 ? 4.2 : 8.6;
  const cardH = Math.min(0.82, 3.25 / rows);
  entries.forEach((entry, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = 0.6 + col * (cardW + 0.35);
    const y = 1.3 + row * (cardH + 0.22);
    page.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: cardW,
      h: cardH,
      fill: { color: pptColor(colors.soft), transparency: 25 },
      line: { color: pptColor(colors.primary), width: 0.75 },
      rectRadius: 0.1,
    });
    page.addText(entry.term, {
      x: x + 0.18,
      y: y + 0.06,
      w: cardW - 0.36,
      h: 0.3,
      fontSize: 15,
      bold: true,
      color: pptColor(colors.primary),
      fontFace: theme.headingFont,
    });
    if (entry.detail) {
      page.addText(entry.detail, {
        x: x + 0.18,
        y: y + 0.34,
        w: cardW - 0.36,
        h: Math.max(0.3, cardH - 0.4),
        fontSize: 11.5,
        color: pptColor(colors.ink),
        fontFace: theme.bodyFont,
        valign: 'top',
      });
    }
  });
  addWorksheetPill(pptx, page, slide, { theme, colors });
  addFooter(pptx, page, { theme, plan, number, total });
}

/** Two columns parsed from bullets like "Label: detail". */
function addComparisonSlide(pptx, page, slide, { theme, colors, plan, number, total, storybook = false }) {
  page.background = { color: pptColor(colors.paper) };
  addContentHeader(pptx, page, slide, { theme, colors, storybook });
  const columns = comparisonColumns(slide.bullets);
  const width = columns.length > 1 ? 4.2 : 8.6;
  columns.forEach((column, index) => {
    const x = 0.6 + index * (width + 0.35);
    page.addShape(pptx.ShapeType.roundRect, {
      x,
      y: 1.3,
      w: width,
      h: 3.2,
      fill: { color: pptColor(colors.soft), transparency: index ? 45 : 20 },
      line: { color: pptColor(index ? colors.accent : colors.primary), width: 1 },
      rectRadius: 0.12,
    });
    page.addText(column.label.toUpperCase(), {
      x: x + 0.25,
      y: 1.5,
      w: width - 0.5,
      h: 0.35,
      fontSize: 13,
      bold: true,
      charSpacing: 1,
      color: pptColor(index ? colors.highlight : colors.primary),
      fontFace: theme.bodyFont,
    });
    page.addText(column.detail, {
      x: x + 0.25,
      y: 1.95,
      w: width - 0.5,
      h: 2.3,
      fontSize: 16,
      color: pptColor(colors.ink),
      fontFace: theme.bodyFont,
      valign: 'top',
      lineSpacingMultiple: 1.1,
    });
  });
  addWorksheetPill(pptx, page, slide, { theme, colors });
  addFooter(pptx, page, { theme, plan, number, total });
}

/** Numbered chips that close the week. */
function addRecapSlide(pptx, page, slide, { theme, colors, plan, number, total, storybook = false }) {
  page.background = { color: pptColor(colors.paper) };
  addContentHeader(pptx, page, slide, { theme, colors, storybook });
  const items = slide.bullets.slice(0, 6);
  const columns = items.length > 3 ? 2 : 1;
  const cardW = columns === 2 ? 4.2 : 8.6;
  items.forEach((item, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = 0.6 + col * (cardW + 0.35);
    const y = 1.3 + row * 0.95;
    page.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: cardW,
      h: 0.72,
      fill: { color: pptColor(colors.soft), transparency: 30 },
      line: { color: pptColor(colors.accent), width: 1 },
      rectRadius: 0.12,
    });
    page.addShape(pptx.ShapeType.ellipse, {
      x: x + 0.18,
      y: y + 0.2,
      w: 0.32,
      h: 0.32,
      fill: { color: pptColor(colors.accent) },
      line: { color: pptColor(colors.accent) },
    });
    page.addText(String(index + 1), {
      x: x + 0.18,
      y: y + 0.2,
      w: 0.32,
      h: 0.32,
      fontSize: 11,
      bold: true,
      color: pptColor(colors.ink),
      fontFace: theme.bodyFont,
      align: 'center',
      valign: 'mid',
    });
    page.addText(item, {
      x: x + 0.62,
      y: y + 0.08,
      w: cardW - 0.8,
      h: 0.56,
      fontSize: 12.5,
      color: pptColor(colors.ink),
      fontFace: theme.bodyFont,
      valign: 'mid',
    });
  });
  addWorksheetPill(pptx, page, slide, { theme, colors });
  addFooter(pptx, page, { theme, plan, number, total });
}

async function addContentSlide(pptx, page, slide, { design, autoId, plan, number, total, slideIndex = 0 }) {
  const theme = design.theme;
  const colors = theme.colors;
  const storybook = isStorybook(design);
  const slideAccent = getSlideAccent(colors, slide, slideIndex);
  page.background = { color: pptColor(colors.paper) };
  const layout = slideLayoutFor(slide, { hasImage: true });
  const aiArt = String(slide.image || '').startsWith('data:');
  const image = await slideImageData(slide, { autoId, colors, plan });

  if (isFullBleed(design) && image && !['vocabulary', 'comparison', 'recap'].includes(layout)) {
    await addFullBleedContentSlide(pptx, page, slide, { design, number, total, layout, image, aiArt });
    return;
  }

  if (layout === 'big-idea') {
    addBigIdeaSlide(pptx, page, slide, { theme, colors, image });
    return;
  }

  if (layout === 'quote') {
    page.addText('\u201C', {
      x: 0.6,
      y: 0.45,
      w: 1.5,
      h: 0.9,
      fontSize: 72,
      bold: true,
      color: pptColor(colors.accent),
      fontFace: theme.headingFont,
    });
    page.addText(slide.title, {
      x: 1.2,
      y: 1.2,
      w: 7.6,
      h: 2.1,
      fontSize: 28,
      bold: true,
      color: pptColor(colors.ink),
      fontFace: theme.headingFont,
      align: 'center',
      valign: 'mid',
      fit: 'shrink',
    });
    if (slide.bullets.length) {
      page.addText(slide.bullets.join('\n'), {
        x: 1.6,
        y: 3.45,
        w: 6.8,
        h: 1.1,
        fontSize: 16,
        color: pptColor(colors.muted),
        fontFace: theme.bodyFont,
        align: 'center',
      });
    }
    addFooter(pptx, page, { theme, plan, number, total });
    return;
  }

  if (layout === 'vocabulary') {
    addVocabularySlide(pptx, page, slide, { theme, colors, plan, number, total, storybook });
    return;
  }
  if (layout === 'comparison') {
    addComparisonSlide(pptx, page, slide, { theme, colors, plan, number, total, storybook });
    return;
  }
  if (layout === 'recap') {
    addRecapSlide(pptx, page, slide, { theme, colors, plan, number, total, storybook });
    return;
  }

  addContentHeader(pptx, page, slide, { theme, colors, storybook, slideAccent });

  if (layout === 'activity') {
    page.addShape(pptx.ShapeType.roundRect, {
      x: 0.5,
      y: 1.15,
      w: 9,
      h: 3.7,
      fill: { color: pptColor(colors.soft), transparency: 55 },
      line: { color: pptColor(colors.primary), width: 1 },
      rectRadius: 0.12,
    });
  }

  const sideImage = layout === 'bullets-image' || layout === 'activity' || storybook;
  if (slide.bullets.length) {
    page.addText(
      slide.bullets.map((bullet) => ({ text: bullet, options: { bullet: true, breakLine: true } })),
      {
        x: 0.7,
        y: 1.2,
        w: sideImage ? (storybook ? 5.45 : 5.7) : 7.9,
        h: sideImage ? 3.35 : 3.2,
        fontSize: 18,
        color: pptColor(colors.ink),
        fontFace: theme.bodyFont,
        lineSpacingMultiple: 1.15,
        fit: 'shrink',
      }
    );
  }
  if (image && sideImage) {
    const size = storybook ? 2.95 : 2.45;
    page.addImage({ data: image, x: storybook ? 6.55 : 6.85, y: storybook ? 1.45 : 1.35, w: size, h: size, sizing: cover(size, size) });
  } else if (image) {
    page.addImage({ data: image, x: 8.7, y: 3.95, w: 0.9, h: 0.9, sizing: cover(0.9, 0.9) });
  }

  addWorksheetPill(pptx, page, slide, { theme, colors, slideAccent });

  addFooter(pptx, page, { theme, plan, number, total });
}

/**
 * Real 16:9 PowerPoint deck with speaker notes, theme styling, illustrations
 * and a fixed Fade transition on every slide. Returns the file so callers can
 * download it (the app) or write it (tests) - no browser APIs needed to build.
 * Uses the vendored PptxGenJS UMD bundle (globalThis.PptxGenJS).
 */
export async function buildSlidesPptx(kit, { fileName, design } = {}) {
  const PptxGenJS = globalThis.PptxGenJS;
  if (!PptxGenJS) throw new Error('PowerPoint export is not available: the pptxgenjs library failed to load.');
  if (!kit || !kit.plan || !(kit.slides || []).length) throw new Error('There are no slides to export yet.');

  const resolved = resolveDesign(design || kit.design);
  const plan = kit.plan;
  const autoId = illustrationSceneForSubject(plan.meta.subject, plan.meta.gradeLevel);
  const total = kit.slides.length + 1;
  const fullBleed = isFullBleed(resolved);
  const heroOverride = fullBleed
    ? kit.slides.find((slide) => String(slide?.image || '').startsWith('data:'))?.image || ''
    : '';

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = CONFIG.appName;
  pptx.company = CONFIG.appName;
  pptx.title = plan.meta.topic || 'Lesson Kit';
  pptx.subject = [plan.meta.gradeLabel, plan.meta.subject, plan.meta.week].filter(Boolean).join(' · ');

  await addTitleSlide(pptx, { plan, design: resolved, autoId, heroOverride });

  let number = 2;
  for (let slideIndex = 0; slideIndex < kit.slides.length; slideIndex++) {
    const slide = kit.slides[slideIndex];
    const page = pptx.addSlide();
    if (slide.type === 'divider') {
      const image = fullBleed
        ? await slideImageData(slide, { autoId, colors: resolved.theme.colors, plan })
        : '';
      if (image)
        await addFullBleedDividerSlide(pptx, page, slide, {
          design: resolved,
          plan,
          image,
          aiArt: String(slide.image || '').startsWith('data:'),
          slideIndex,
        });
      else await addDividerSlide(pptx, page, slide, { design: resolved, autoId, plan, slideIndex });
    } else {
      await addContentSlide(pptx, page, slide, {
        design: resolved,
        autoId,
        plan,
        number,
        total,
        slideIndex,
      });
    }
    if (slide.notes) page.addNotes(slide.notes);
    number += 1;
  }

  const safeName =
    fileName ||
    `${slugify(
      [plan.meta.templateName, plan.meta.week, plan.meta.subject, plan.meta.gradeLabel].filter(Boolean).join(' ')
    )}-slides.pptx`;

  // arraybuffer works in Node tests (vendored JSZip); the app gets a Blob.
  const outputType = typeof document === 'undefined' ? 'arraybuffer' : 'blob';
  const raw = await pptx.write({ outputType });
  let blob =
    raw instanceof Blob
      ? raw
      : new Blob([raw], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  try {
    blob = await addFadeTransitions(blob);
  } catch (error) {
    // A missing transition must never cost the teacher the whole deck.
    console.warn('Fade transition skipped:', error);
  }
  return { blob, fileName: safeName };
}

/** Builds the deck and downloads it in the browser. */
export async function exportSlidesPptx(kit, options) {
  const { blob, fileName } = await buildSlidesPptx(kit, options);
  downloadBlob(blob, fileName);
  return fileName;
}

/** Printable worksheets + answer key as a Word document. */
export function buildWorksheetsDocx(kit, { paper = CONFIG.export.paper } = {}) {
  if (!kit || !(kit.worksheets || []).length) throw new Error('There are no worksheets to export yet.');
  const { Document, AlignmentType, PageOrientation } = docxLib();
  const size = PAPER_TWIPS[paper] || PAPER_TWIPS.A4;
  const meta = kit.plan?.meta || {};

  const children = [
    docxParagraph(meta.school || 'Republic of the Philippines \u00B7 Department of Education', {
      size: 18,
      alignment: AlignmentType.CENTER,
    }),
    docxParagraph('STUDENT LEARNING ACTIVITY SHEETS', {
      size: 24,
      bold: true,
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 40 },
    }),
  ];
  if (meta.topic) {
    children.push(docxParagraph(meta.topic, { size: 20, italics: true, alignment: AlignmentType.CENTER }));
  }
  children.push(
    docxParagraph([meta.gradeLabel, meta.subject, meta.week].filter(Boolean).join(' \u00B7 '), {
      size: 18,
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
    })
  );

  kit.worksheets.forEach((sheet, index) => {
    children.push(
      docxParagraph(`${sheet.code}: ${sheet.title}`, {
        bold: true,
        size: 22,
        pageBreakBefore: index > 0,
        spacing: { before: 160, after: 60 },
      })
    );
    children.push(docxParagraph('Name: ______________________________   Date: ______________', { size: 18 }));
    if (sheet.directions) {
      children.push(docxParagraph(`Directions: ${sheet.directions}`, { italics: true, size: 18 }));
    }
    sheet.items.forEach((item, itemIndex) => {
      children.push(docxParagraph(`${itemIndex + 1}. ${item}`, { spacing: { before: 40 } }));
    });
  });

  children.push(docxParagraph('ANSWER KEY', { bold: true, size: 24, pageBreakBefore: true, spacing: { after: 80 } }));
  kit.worksheets.forEach((sheet) => {
    children.push(docxParagraph(sheet.code, { bold: true, size: 20, spacing: { before: 80 } }));
    sheet.answerKey.forEach((answer, answerIndex) => {
      children.push(docxParagraph(`${answerIndex + 1}. ${answer}`, { size: 18 }));
    });
  });

  const doc = new Document({
    creator: CONFIG.appName,
    title: 'Student Learning Activity Sheets',
    sections: [
      {
        properties: {
          page: {
            size: { width: size.width, height: size.height, orientation: PageOrientation.PORTRAIT },
            margin: { top: 720, right: 720, bottom: 720, left: 720 },
          },
        },
        children,
      },
    ],
  });

  return doc;
}

export async function exportWorksheetsDocx(kit, { paper = CONFIG.export.paper } = {}) {
  const doc = buildWorksheetsDocx(kit, { paper });
  const { Packer } = docxLib();
  const blob = await Packer.toBlob(doc);
  const filename = `${slugify(
    [kit.plan?.meta?.templateName, kit.plan?.meta?.week, 'worksheets', kit.plan?.meta?.gradeLabel].filter(Boolean).join(' ')
  )}.docx`;
  downloadBlob(blob, filename);
  return filename;
}
