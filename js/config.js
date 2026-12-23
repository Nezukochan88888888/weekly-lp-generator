/**
 * Deployment configuration.
 *
 * Feature flags are the seam for later phases (accounts, research analytics,
 * ads, donations, server-proxied "powered mode"). Adapters read these flags;
 * the core app never branches on them directly.
 */
export const CONFIG = {
  appName: 'DepEd Lesson Plan Generator',
  version: '0.1.0',

  features: {
    // 'none' | 'optional' | 'required'  (future: Supabase Auth)
    auth: 'none',
    // 'none' | 'supabase'  (future: research event logging)
    analytics: 'none',
    // future: AdSense slots, only rendered when true
    ads: false,
    // future: server-proxied Gemini using the project's own paid key
    poweredMode: false,
    donations: { enabled: false, url: '' },
  },

  ai: {
    apiBase: 'https://generativelanguage.googleapis.com/v1beta',
    // Empty string = auto-discover the best available flash model.
    defaultModel: '',
    temperature: 0.7,
    maxOutputTokens: 32768,
    retryDelaysMs: [2000, 5000, 10000],
    // Per-request cap so a stalled connection can never spin forever. Big
    // weekly ILAW generations can run long on flash models, hence 5 minutes.
    requestTimeoutMs: 300000,
    // 0 disables "thinking" for lower latency; null omits thinkingConfig.
    thinkingBudget: 0,
  },

  storage: {
    prefix: 'lpttx.',
  },

  export: {
    paper: 'A4',
    font: 'Arial',
    bodyFontSizePt: 10,
  },
};

/** Quiz lengths the form offers; anything else falls back to 5. */
export const QUIZ_LENGTHS = [5, 10, 20];

export function normalizeQuizLength(value) {
  const count = Number(value);
  return QUIZ_LENGTHS.includes(count) ? count : 5;
}

/** Paper sizes in twips (1 inch = 1440 twips). */
export const PAPER_TWIPS = {
  A4: { width: 11906, height: 16838 },
  Letter: { width: 12240, height: 15840 },
  Folio: { width: 12240, height: 18720 }, // 8.5 x 13 in (long bond)
  Legal: { width: 12240, height: 20160 },
};

/** Paper sizes for print CSS. */
export const PAPER_PRINT_MM = {
  A4: { width: 210, height: 297 },
  Letter: { width: 216, height: 279 },
  Folio: { width: 216, height: 330 },
  Legal: { width: 216, height: 356 },
};
