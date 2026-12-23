/**
 * App state + persistence.
 *
 * localStorage holds: profile, settings, last form values, current draft.
 * The API key lives in sessionStorage unless "remember" is checked.
 */
import { CONFIG } from './config.js';
import { DEFAULT_DESIGN, normalizeDesign } from './design.js';
import { LocalStorageAdapter, KeyStore } from './storage.js';

const stateStore = new LocalStorageAdapter(CONFIG.storage.prefix);
const apiKeyStore = new KeyStore(CONFIG.storage.prefix + 'apiKey');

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
  model: '',
  paper: CONFIG.export.paper,
  rememberKey: false,
};

export const state = {
  profile: { ...DEFAULT_PROFILE, ...stateStore.get('profile', {}) },
  settings: { ...DEFAULT_SETTINGS, ...stateStore.get('settings', {}) },
  form: stateStore.get('form', {}),
  design: normalizeDesign({ ...DEFAULT_DESIGN, ...stateStore.get('design', {}) }),
  apiKey: apiKeyStore.load(),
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
    apiKeyStore.save(state.apiKey.trim(), state.settings.rememberKey);
  },
  clearKey() {
    apiKeyStore.clear();
    state.apiKey = '';
  },
};

export function saveDraft(ir) {
  if (ir) stateStore.set('draft', ir);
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
    settings: { ...state.settings, model: state.settings.model },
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
    state.settings = { ...state.settings, ...safe };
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
