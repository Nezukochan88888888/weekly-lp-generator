/**
 * Design system shared by the Word and PowerPoint renderers.
 *
 * The IR stays content-only: a design object travels next to the lesson plan
 * in the kit draft. One theme styles both outputs, so the printed plan and the
 * projected deck look like one kit.
 */

export const DEFAULT_DESIGN = {
  themeId: 'deped-classic',
  accent: '',
  accentPalette: [], // Optional: [accent1, accent2, accent3, accent4] for multi-color decks
  deckStyle: 'storybook',
  illustrations: { slides: true, plan: false },
  aiIllustrations: true,
  // 'gemini' keeps slide prompts off shared third-party spaces unless opted in.
  imageSource: 'gemini',
  logo: '',
};

export const DESIGN_THEMES = [
  {
    id: 'deped-classic',
    name: 'DepEd Classic',
    tagline: 'Official blue, gold and red',
    colors: {
      primary: '#0038A8',
      accent: '#FCD116',
      highlight: '#CE1126',
      ink: '#1F2933',
      paper: '#FFFFFF',
      muted: '#5F6B7A',
      soft: '#E8EEF9',
    },
    headingFont: 'Arial',
    bodyFont: 'Arial',
  },
  {
    id: 'playful-kinder',
    name: 'Playful Kinder',
    tagline: 'Friendly green and cream',
    colors: {
      primary: '#41815D',
      accent: '#F2B134',
      highlight: '#E8604C',
      ink: '#1F3954',
      paper: '#FFF9F0',
      muted: '#5B6B62',
      soft: '#B0DBBD',
    },
    headingFont: 'Trebuchet MS',
    bodyFont: 'Trebuchet MS',
  },
  {
    id: 'sunrise',
    name: 'Sunrise',
    tagline: 'Warm orange and coral',
    colors: {
      primary: '#C2410C',
      accent: '#F59E0B',
      highlight: '#BE123C',
      ink: '#3F1D0B',
      paper: '#FFF7ED',
      muted: '#7C5A44',
      soft: '#FFEDD5',
    },
    headingFont: 'Georgia',
    bodyFont: 'Verdana',
  },
  {
    id: 'forest',
    name: 'Forest',
    tagline: 'Calm green and gold',
    colors: {
      primary: '#1F5C3A',
      accent: '#D7A62A',
      highlight: '#B45309',
      ink: '#14281D',
      paper: '#F5FBF6',
      muted: '#4F6B58',
      soft: '#D6EAD9',
    },
    headingFont: 'Georgia',
    bodyFont: 'Verdana',
  },
  {
    id: 'ink-saver',
    name: 'Ink-saver',
    tagline: 'Print-friendly monochrome',
    colors: {
      primary: '#1F2933',
      accent: '#5F6B7A',
      highlight: '#1F2933',
      ink: '#111111',
      paper: '#FFFFFF',
      muted: '#52606D',
      soft: '#F0F2F5',
    },
    headingFont: 'Arial',
    bodyFont: 'Arial',
  },
  {
    id: 'notebooklm-style',
    name: 'Classroom Spectrum',
    tagline: 'Dark blue, cream, four accent colors',
    colors: {
      primary: '#0E2040',
      accent: '#008080',
      highlight: '#E86F51',
      ink: '#0E2040',
      paper: '#FAF7F2',
      muted: '#5E54A5',
      soft: '#E1DACD',
      // Extended palette for multi-color slides
      accent1: '#008080', // teal
      accent2: '#E86F51', // coral
      accent3: '#5E54A5', // purple
      accent4: '#D6961E', // gold
    },
    headingFont: 'Calibri',
    bodyFont: 'Calibri',
  },
];

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function isHexColor(value) {
  return HEX_COLOR.test(String(value || '').trim());
}

/** Fills in defaults and rejects values that came from an old draft. */
export function normalizeDesign(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const themeId = DESIGN_THEMES.some((theme) => theme.id === source.themeId)
    ? source.themeId
    : DEFAULT_DESIGN.themeId;
  const illustrations =
    source.illustrations && typeof source.illustrations === 'object' ? source.illustrations : {};
  const logo =
    typeof source.logo === 'string' && /^data:image\//i.test(source.logo) ? source.logo : '';
  const deckStyle = ['clean', 'full-bleed'].includes(source.deckStyle) ? source.deckStyle : 'storybook';
  const imageSource = ['auto', 'gemini', 'free'].includes(source.imageSource)
    ? source.imageSource
    : 'gemini';
  const accentPalette = Array.isArray(source.accentPalette)
    ? source.accentPalette.filter(isHexColor).map(c => c.toLowerCase())
    : [];
  return {
    themeId,
    accent: isHexColor(source.accent) ? source.accent.toLowerCase() : '',
    accentPalette,
    deckStyle,
    illustrations: {
      // The deck is always illustrated; only the Word plan is optional.
      slides: true,
      plan: Boolean(illustrations.plan),
    },
    // AI-generated slide illustrations are on unless explicitly turned off.
    aiIllustrations: source.aiIllustrations === false ? false : true,
    imageSource,
    logo,
  };
}

export function getTheme(id) {
  return DESIGN_THEMES.find((theme) => theme.id === id) || DESIGN_THEMES[0];
}

export function withAccent(theme, accent) {
  if (!isHexColor(accent)) return theme;
  return { ...theme, colors: { ...theme.colors, accent: accent.toLowerCase() } };
}

/** Normalized design plus the resolved theme (accent applied). */
export function resolveDesign(raw) {
  const design = normalizeDesign(raw);
  const theme = withAccent(getTheme(design.themeId), design.accent);
  return { ...design, theme, accentPalette: design.accentPalette };
}

/** '#0038A8' -> '0038A8' for the docx shading/color options. */
export function plainHex(color) {
  return String(color || '').replace('#', '').toUpperCase();
}

export function slideLayoutFor(slide, { hasImage = false } = {}) {
  if (slide && slide.layout && slide.layout !== 'auto') return slide.layout;
  if (slide && slide.type === 'divider') return 'divider';
  if (slide && slide.worksheetCode) return 'activity';
  if (slide && slide.title && !(slide.bullets || []).length) return 'big-idea';
  return hasImage ? 'bullets-image' : 'bullets';
}
