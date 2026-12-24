/**
 * Pure kit-editing helpers shared by the controller, editors, and tests.
 * These keep worksheet codes unique and slide day sections contiguous/unique.
 */

/** Lowest unused WS-n code (case-insensitive, trimmed). */
export function nextWorksheetCode(worksheets = []) {
  const used = new Set(
    (Array.isArray(worksheets) ? worksheets : [])
      .map((sheet) => String(sheet?.code || '').trim().toUpperCase())
      .filter(Boolean)
  );
  let n = 1;
  while (used.has(`WS-${n}`)) n += 1;
  return `WS-${n}`;
}

/** Slide day label used for grouping. */
export function slideDayLabel(slide) {
  return String(slide?.day || '').trim() || 'Unassigned';
}

/** Day given to a newly appended slide: last non-empty slide day, then first plan day, then Monday. */
export function defaultSlideDay(slides = [], days = []) {
  const list = Array.isArray(slides) ? slides : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const day = String(list[i]?.day || '').trim();
    if (day) return day;
  }
  const firstDay = Array.isArray(days) ? String(days[0] || '').trim() : '';
  return firstDay || 'Monday';
}

/** Contiguous day sections in slide order, each with a unique id. */
export function slideDaySections(slides = []) {
  const sections = [];
  (Array.isArray(slides) ? slides : []).forEach((slide, index) => {
    const day = slideDayLabel(slide);
    const last = sections[sections.length - 1];
    if (!last || last.day !== day) {
      sections.push({ id: `slide-day-${sections.length}`, day, indices: [index] });
    } else {
      last.indices.push(index);
    }
  });
  return sections;
}

/** One jump target per unique day, pointing at that day's first section. */
export function slideDayJumpTargets(slides = []) {
  const seen = new Set();
  const targets = [];
  for (const section of slideDaySections(slides)) {
    if (seen.has(section.day)) continue;
    seen.add(section.day);
    targets.push({ day: section.day, targetId: section.id });
  }
  return targets;
}

/** Reordering is allowed only within the same contiguous day section. */
export function canMoveSlide(slides, index, direction) {
  if (!Array.isArray(slides) || direction !== 1 && direction !== -1) return false;
  const target = index + direction;
  if (index < 0 || index >= slides.length || target < 0 || target >= slides.length) return false;
  return slideDayLabel(slides[index]) === slideDayLabel(slides[target]);
}

/** Swaps a slide with its same-day neighbour; no-op at day boundaries. */
export function moveSlideWithinDay(slides, index, direction) {
  if (!canMoveSlide(slides, index, direction)) return false;
  const target = index + direction;
  [slides[index], slides[target]] = [slides[target], slides[index]];
  return true;
}

/**
 * Changes a slide's day and moves it to the end of the target day's run so
 * day sections stay contiguous. Returns the slide's new index.
 */
export function setSlideDay(slides, index, day) {
  if (!Array.isArray(slides) || index < 0 || index >= slides.length) return index;
  const nextDay = String(day ?? '').trim() || 'Unassigned';
  const current = slides[index];
  if (slideDayLabel(current) === nextDay) {
    current.day = nextDay;
    return index;
  }
  const [slide] = slides.splice(index, 1);
  slide.day = nextDay;
  let insertAt = -1;
  for (let i = slides.length - 1; i >= 0; i -= 1) {
    if (slideDayLabel(slides[i]) === nextDay) {
      insertAt = i + 1;
      break;
    }
  }
  if (insertAt === -1) insertAt = slides.length;
  slides.splice(insertAt, 0, slide);
  return insertAt;
}
