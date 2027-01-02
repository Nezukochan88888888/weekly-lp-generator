/**
 * App state + persistence.
 *
 * localStorage holds: profile, settings, last form values, current draft.
 * API keys are kept per provider in sessionStorage unless "remember" is
 * checked, in which case they go to localStorage.
 */
import { CONFIG, DEFAULT_PROVIDER, PROVIDERS } from './config.js';
import { DEFAULT_DESIGN, normalizeDesign } from './design.js';
import { LocalStorageAdapter, KeyStore } from './storage.js';

const stateStore = new LocalStorageAdapter(CONFIG.storage.prefix);
const keyStores = new Map();

/**
 * Each provider gets its own key slot. Gemini keeps the legacy slot name so
 * keys saved before multi-provider support carry over with no migration.
 */
function keyStoreFor(providerId) {
  const id = PROVIDERS[providerId] ? providerId : DEFAULT_PROVIDER;
  if (!keyStores.has(id)) {
    const storageKey = CONFIG.storage.prefix + (id === DEFAULT_PROVIDER ? 'apiKey' : `apiKey.${id}`);
    keyStores.set(id, new KeyStore(storageKey));
  }
  return keyStores.get(id);
}

export const DEFAULT_PROFILE = {
  region: '',
  division: '',
  school: '',
  teacher: '',
  teacherPosition: 'Teacher',
  section: '',
  schoolYear: '',
  checkedBy: '',
  checkedByPosition: 'Master Teacher I',
  notedBy: '',
  notedByPosition: 'School Principal',
};

export const DEFAULT_SETTINGS = {
  provider: DEFAULT_PROVIDER,
  models: {},
  paper: CONFIG.export.paper,
  rememberKey: false,
};

/**
 * Normalizes persisted settings and migrates the old single `model` field
 * into `models.gemini`, so existing browsers upgrade cleanly.
 */
export function normalizeSettings(raw = {}) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const provider = PROVIDERS[input.provider] ? input.provider : DEFAULT_PROVIDER;
  const models = {};
  if (input.models && typeof input.models === 'object') {
    for (const [id, value] of Object.entries(input.models)) {
      if (PROVIDERS[id] && typeof value === 'string' && value.trim()) models[id] = value.trim();
    }
  }
  if (typeof input.model === 'string' && input.model.trim() && !models[DEFAULT_PROVIDER]) {
    models[DEFAULT_PROVIDER] = input.model.trim();
  }
  return {
    provider,
    models,
    paper: input.paper || CONFIG.export.paper,
    rememberKey: Boolean(input.rememberKey),
  };
}

const initialSettings = normalizeSettings(stateStore.get('settings', {}));

export const state = {
  profile: { ...DEFAULT_PROFILE, ...stateStore.get('profile', {}) },
  settings: initialSettings,
  form: stateStore.get('form', {}),
  design: normalizeDesign({ ...DEFAULT_DESIGN, ...stateStore.get('design', {}) }),
  apiKey: keyStoreFor(initialSettings.provider).load(),
  ir: null,
  slides: [],
  worksheets: [],
  busy: false,
};

export const persist = {
  profile() {
    stateStore.set('profile', state.profile);
  },
  settings() {
    stateStore.set('settings', state.settings);
  },
  form() {
    stateStore.set('form', state.form);
  },
  design() {
    stateStore.set('design', state.design);
  },
  key() {
    keyStoreFor(state.settings.provider).save(state.apiKey.trim(), state.settings.rememberKey);
  },
  clearKey() {
    keyStoreFor(state.settings.provider).clear();
    state.apiKey = '';
  },
};

/** Model override for the active provider ('' means auto-pick). */
export function currentModel() {
  return state.settings.models[state.settings.provider] || '';
}

export function setModelForCurrent(value) {
  const model = String(value || '').trim();
  if (model) state.settings.models[state.settings.provider] = model;
  else delete state.settings.models[state.settings.provider];
  persist.settings();
}

/**
 * Switch the active provider, stashing the current key and loading the target
 * provider's saved key. Returns false for unknown ids or the same provider.
 */
export function switchProvider(providerId) {
  if (!PROVIDERS[providerId] || providerId === state.settings.provider) return false;
  if (state.apiKey.trim()) {
    keyStoreFor(state.settings.provider).save(state.apiKey.trim(), state.settings.rememberKey);
  }
  state.settings.provider = providerId;
  state.apiKey = keyStoreFor(providerId).load();
  persist.settings();
  return true;
}

export function saveDraft(ir) {
  if (ir) stateStore.set('draft', ir);
}

/**
 * The draft as persisted: AI illustrations are big base64 data URIs, so they
 * stay in memory for the session and are never written to localStorage
 * (which would blow its quota and silently lose the whole draft).
 */
export function kitDraftPayload() {
  if (!state.ir) return null;
  return {
    plan: state.ir,
    slides: (state.slides || []).map((slide) =>
      String(slide?.image || '').startsWith('data:') ? { ...slide, image: '' } : slide
    ),
    worksheets: state.worksheets || [],
    design: state.design,
  };
}

export function saveKitDraft() {
  const payload = kitDraftPayload();
  if (payload) saveDraft(payload);
}

export function loadDraft() {
  return stateStore.get('draft', null);
}

export function clearDraft() {
  stateStore.remove('draft');
}

export function exportAllData() {
  return {
    app: 'deped-lesson-plan-generator',
    version: CONFIG.version,
    exportedAt: new Date().toISOString(),
    profile: state.profile,
    settings: { ...state.settings, models: { ...state.settings.models } },
    form: state.form,
    design: state.design,
    draft: state.ir,
    // Session-only AI illustrations are base64 data URIs: strip them so a
    // backup stays small and restorable (the built-in art is picked again).
    slides: (state.slides || []).map((slide) =>
      String(slide?.image || '').startsWith('data:') ? { ...slide, image: '' } : slide
    ),
    worksheets: state.worksheets,
  };
}

export function importAllData(data) {
  if (!data || typeof data !== 'object') throw new Error('Invalid backup file.');
  if (data.profile) {
    state.profile = { ...DEFAULT_PROFILE, ...data.profile };
    persist.profile();
  }
  if (data.form) {
    state.form = data.form;
    persist.form();
  }
  if (data.settings) {
    const { rememberKey, ...safe } = data.settings;
    state.settings = normalizeSettings({ ...state.settings, ...safe });
    state.apiKey = keyStoreFor(state.settings.provider).load();
    persist.settings();
  }
  if (data.design) {
    state.design = normalizeDesign(data.design);
    persist.design();
  }
  return {
    plan: data.draft || null,
    slides: Array.isArray(data.slides) ? data.slides : [],
    worksheets: Array.isArray(data.worksheets) ? data.worksheets : [],
    design: data.design ? state.design : null,
  };
}
