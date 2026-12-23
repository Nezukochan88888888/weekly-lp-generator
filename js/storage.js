/**
 * Storage adapters. Everything the app persists goes through these, so a
 * future Supabase adapter can replace LocalStorageAdapter without touching
 * the rest of the code.
 */

export class LocalStorageAdapter {
  constructor(prefix = '') {
    this.prefix = prefix;
  }

  _key(key) {
    return this.prefix + key;
  }

  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(this._key(key));
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  set(key, value) {
    try {
      localStorage.setItem(this._key(key), JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  remove(key) {
    localStorage.removeItem(this._key(key));
  }
}

/**
 * The Gemini key is sensitive: it is kept in sessionStorage unless the
 * teacher explicitly opts into "remember on this device" (localStorage).
 */
export class KeyStore {
  constructor(storageKey) {
    this.storageKey = storageKey;
    this.sessionKey = storageKey + '.session';
  }

  load() {
    return sessionStorage.getItem(this.sessionKey) || localStorage.getItem(this.storageKey) || '';
  }

  save(key, remember) {
    this.clear();
    if (!key) return;
    if (remember) localStorage.setItem(this.storageKey, key);
    else sessionStorage.setItem(this.sessionKey, key);
  }

  clear() {
    localStorage.removeItem(this.storageKey);
    sessionStorage.removeItem(this.sessionKey);
  }

  isRemembered() {
    return Boolean(localStorage.getItem(this.storageKey));
  }
}
