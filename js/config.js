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
    provider: 'gemini',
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

/**
 * AI provider presets. `gemini` uses the native Gemini REST client; every
 * other preset is OpenAI-compatible (chat/completions + /models + Bearer key)
 * and shares the same adapter. Keys are stored separately per provider id.
 *
 * `pick` is an ordered list of [regex, points] used to auto-pick a model when
 * the model field is left blank. Manual model ids always win.
 */
export const DEFAULT_PROVIDER = 'gemini';

export const PROVIDERS = {
  gemini: {
    id: 'gemini',
    kind: 'gemini',
    label: 'Google Gemini',
    badge: '',
    apiBase: 'https://generativelanguage.googleapis.com/v1beta',
    keyLabel: 'Gemini API key',
    keyPlaceholder: 'AIza...',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyLinkLabel: 'Get a Gemini API key',
    keyNote:
      'Free tier available with a personal Gmail account. Your key stays in this browser and is sent only to Google. Slide illustrations default to Gemini; the free Hugging Face option is off unless you choose it in Design.',
    modelPlaceholder: 'Auto - e.g. gemini-3.7-flash',
    modelNote:
      'Leave blank to auto-pick the best flash model, or type a model id when the automatic choice is unavailable.',
    temperature: 0.7,
    maxOutputTokens: 32768,
  },
  openrouter: {
    id: 'openrouter',
    kind: 'openai',
    label: 'OpenRouter',
    badge: 'Free models',
    apiBase: 'https://openrouter.ai/api/v1',
    keyLabel: 'OpenRouter API key',
    keyPlaceholder: 'sk-or-v1...',
    keyUrl: 'https://openrouter.ai/keys',
    keyLinkLabel: 'Get an OpenRouter key',
    keyNote:
      'Free models have ids ending in :free; paid models use your OpenRouter credits. Your key stays in this browser and is sent only to OpenRouter.',
    modelPlaceholder: 'Auto - prefers a free model',
    modelNote:
      'Leave blank to pick a free model automatically, or type any OpenRouter model id (for example deepseek/deepseek-chat:free).',
    tokenField: 'max_tokens',
    temperature: 0.7,
    maxOutputTokens: 16384,
    pick: [
      [':free$', 40],
      ['deepseek', 5],
      ['qwen', 4],
      ['llama', 3],
      ['gpt-oss|gpt-4o-mini|gemini', 3],
      ['mistral|gemma', 2],
      ['r1|reasoning|thinking', -8],
      [':extended|:beta|:thinking|:online', -5],
    ],
  },
  groq: {
    id: 'groq',
    kind: 'openai',
    label: 'Groq',
    badge: 'Free tier',
    apiBase: 'https://api.groq.com/openai/v1',
    keyLabel: 'Groq API key',
    keyPlaceholder: 'gsk_...',
    keyUrl: 'https://console.groq.com/keys',
    keyLinkLabel: 'Get a Groq key',
    keyNote:
      'Has a free tier with rate limits. Your key stays in this browser and is sent only to Groq.',
    modelPlaceholder: 'Auto - e.g. openai/gpt-oss-120b',
    modelNote:
      'Leave blank to auto-pick the strongest general chat model, or type a model id from console.groq.com.',
    tokenField: 'max_tokens',
    temperature: 0.7,
    maxOutputTokens: 16384,
    pick: [
      ['gpt-oss-120b', 55],
      ['llama-3\\.3-70b-versatile', 40],
      ['qwen.*32b', 30],
      ['llama-3\\.1-8b-instant', 20],
      ['70b', 5],
      ['8b|mini|small|lite|scout|guard', -5],
    ],
  },
  xai: {
    id: 'xai',
    kind: 'openai',
    label: 'xAI Grok',
    badge: 'Paid',
    paid: true,
    apiBase: 'https://api.x.ai/v1',
    keyLabel: 'xAI API key',
    keyPlaceholder: 'xai-...',
    keyUrl: 'https://console.x.ai/',
    keyLinkLabel: 'Get an xAI key',
    keyNote:
      'Paid API with no broad free tier; usage is billed to your xAI account. Your key stays in this browser and is sent only to xAI.',
    modelPlaceholder: 'Auto - e.g. grok-4',
    modelNote:
      'Leave blank to auto-pick the newest general Grok model, or type a model id from console.x.ai.',
    tokenField: 'max_tokens',
    temperature: 0.7,
    maxOutputTokens: 16384,
    pick: [
      ['^grok-4(?!.*(mini|fast|image))', 60],
      ['^grok-4', 45],
      ['^grok-3(?!.*mini)', 30],
      ['^grok-3', 20],
      ['mini|fast|image', -10],
    ],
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
