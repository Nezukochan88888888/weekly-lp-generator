/**
 * Minimal Gemini REST client.
 *
 * - Auth via the x-goog-api-key header (never the ?key= query string, which
 *   leaks into logs and browser history).
 * - Model auto-discovery so a hardcoded model id can't silently rot.
 * - Retry with backoff for 429/5xx; clear, human errors for everything else.
 */

export class AIError extends Error {
  constructor(message, { code = 'unknown', retryable = false, status = 0 } = {}) {
    super(message);
    this.name = 'AIError';
    this.code = code;
    this.retryable = retryable;
    this.status = status;
  }
}

function normalizeModelName(name) {
  return String(name || '').replace(/^models\//, '');
}

function modelScore(name = '') {
  const base = normalizeModelName(name);
  if (!/^gemini/.test(base)) return -Infinity;
  if (/embedding|image|tts|audio|live|robotics|computer|veo|imagen/.test(base)) return -1000;
  const versionMatch = base.match(/gemini-(\d+(?:\.\d+)?)/);
  const version = versionMatch ? parseFloat(versionMatch[1]) : 0;
  let score = version * 10;
  if (/flash/.test(base)) score += 3;
  if (/pro/.test(base)) score += 1;
  if (/lite/.test(base)) score -= 1;
  return score;
}

function isPreviewModel(name = '') {
  return /preview|experimental|exp\b/i.test(normalizeModelName(name));
}

/** Ranks image-capable models: newest version first, flash over pro. */
function imageModelScore(name = '') {
  const base = normalizeModelName(name);
  if (!/image/i.test(base)) return -Infinity;
  const versionMatch = base.match(/gemini-(\d+(?:\.\d+)?)/);
  const version = versionMatch ? parseFloat(versionMatch[1]) : 0;
  let score = version * 10;
  if (/pro/.test(base)) score += 3;
  if (/flash/.test(base)) score += 1;
  if (/lite/.test(base)) score -= 2;
  if (/preview|experimental|exp\b/i.test(base)) score -= 1;
  return score;
}

async function safeJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function apiMessage(data) {
  return data?.error?.message || '';
}

export function mapHttpError(status, data) {
  const msg = apiMessage(data);
  if (status === 400) {
    if (/API key not valid|API_KEY_INVALID/i.test(msg)) {
      return new AIError('Your Gemini API key is not valid. Check it in the API setup panel.', {
        code: 'invalid-key',
        status,
      });
    }
    return new AIError(`Gemini rejected the request: ${msg || 'bad request'}.`, { code: 'bad-request', status });
  }
  if (status === 401 || status === 403) {
    return new AIError(
      'This API key is not allowed to use the Gemini API. Make sure it was created in Google AI Studio for a personal account.',
      { code: 'forbidden', status }
    );
  }
  if (status === 404) {
    return new AIError('The selected Gemini model was not found. Try reconnecting in the API setup panel.', {
      code: 'model-not-found',
      status,
    });
  }
  if (status === 429) {
    return new AIError('Gemini rate limit or free-tier quota reached. Wait a minute and try again.', {
      code: 'quota',
      retryable: true,
      status,
    });
  }
  if (status >= 500) {
    return new AIError('Gemini is having problems right now. Retrying may help.', {
      code: 'server',
      retryable: true,
      status,
    });
  }
  return new AIError(`Gemini error (${status}): ${msg || 'unknown error'}.`, { code: 'http', status });
}

function parseJsonLoose(text) {
  const raw = String(text || '').trim();
  try {
    return JSON.parse(raw);
  } catch {
    /* fall through */
  }
  const unfenced = raw.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(unfenced);
  } catch {
    /* fall through */
  }
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(unfenced.slice(start, end + 1));
    } catch {
      /* fall through */
    }
  }
  return null;
}

export class GeminiClient {
  constructor({
    apiKey,
    model = '',
    apiBase = 'https://generativelanguage.googleapis.com/v1beta',
    temperature = 0.7,
    maxOutputTokens = 32768,
    retryDelaysMs = [2000, 5000, 10000],
    requestTimeoutMs = 0,
    thinkingBudget = null,
    fetchImpl,
  } = {}) {
    this.apiKey = String(apiKey || '').trim();
    this.model = model || '';
    this.imageModel = '';
    this.imageModelChecked = false;
    this.apiBase = apiBase.replace(/\/+$/, '');
    this.temperature = temperature;
    this.maxOutputTokens = maxOutputTokens;
    this.retryDelaysMs = retryDelaysMs;
    this.requestTimeoutMs = requestTimeoutMs;
    this.thinkingBudget = thinkingBudget;
    this.fetchImpl = fetchImpl || ((...args) => fetch(...args));
    this.activeController = null;
  }

  headers() {
    return { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey };
  }

  /** Abort the in-flight request, if any (used by the Cancel button). */
  cancel() {
    if (this.activeController) this.activeController.abort();
  }

  /**
   * fetch with an optional timeout. A stalled connection must never leave the
   * UI spinning forever, so the timeout rejects with a clear, non-retryable
   * error and aborts the request.
   */
  async request(url, options = {}) {
    const controller = new AbortController();
    this.activeController = controller;
    let timer = null;
    let timedOut = false;

    const fetchPromise = Promise.resolve().then(() =>
      this.fetchImpl(url, { ...options, signal: controller.signal })
    );
    // The race below may settle before fetch does; keep a handler attached so
    // a late abort rejection is never reported as unhandled.
    fetchPromise.catch(() => {});

    const timeoutMs = Number(this.requestTimeoutMs) || 0;
    const timeoutPromise = new Promise((resolve, reject) => {
      if (!(timeoutMs > 0)) return;
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(
          new AIError('Gemini took too long to respond. Check your connection and try again.', {
            code: 'timeout',
          })
        );
      }, timeoutMs);
    });

    try {
      return await Promise.race([fetchPromise, timeoutPromise]);
    } catch (error) {
      if (timedOut) {
        throw new AIError('Gemini took too long to respond. Check your connection and try again.', {
          code: 'timeout',
        });
      }
      if (error?.name === 'AbortError' || controller.signal.aborted) {
        throw new AIError('Generation was cancelled.', { code: 'cancelled' });
      }
      if (error instanceof AIError) throw error;
      throw new AIError(
        `Could not reach Gemini (${error?.message || 'network error'}). Check your connection and try again.`,
        { code: 'network' }
      );
    } finally {
      if (timer) clearTimeout(timer);
      if (this.activeController === controller) this.activeController = null;
    }
  }

  async listModels() {
    const response = await this.request(`${this.apiBase}/models?pageSize=200`, {
      headers: this.headers(),
    });
    const data = await safeJson(response);
    if (!response.ok) throw mapHttpError(response.status, data);
    return data?.models || [];
  }

  async resolveModel() {
    if (this.model) return normalizeModelName(this.model);
    const models = await this.listModels();
    const usable = models.filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'));
    if (!usable.length) {
      throw new AIError('No Gemini model is available for this key.', { code: 'no-model' });
    }
    // Stability first (preview models come and go), then version, then flash.
    const stable = usable.filter((m) => !isPreviewModel(m.name));
    const pool = stable.length ? stable : usable;
    const best = pool.sort((a, b) => modelScore(b.name) - modelScore(a.name))[0];
    this.model = normalizeModelName(best.name);
    return this.model;
  }

  /**
   * The image-capable model used for slide illustrations, discovered from the
   * same key. Returns '' when the key has no image model, so callers can fall
   * back to the built-in illustrations instead of failing.
   */
  async resolveImageModel() {
    if (this.imageModel) return this.imageModel;
    if (this.imageModelChecked) return '';
    const models = await this.listModels();
    const usable = models.filter((m) => {
      const base = normalizeModelName(m.name);
      return (
        (m.supportedGenerationMethods || []).includes('generateContent') &&
        /image/i.test(base) &&
        !/embedding|tts|audio|live|robotics|computer|veo|imagen/i.test(base)
      );
    });
    this.imageModelChecked = true;
    if (!usable.length) return '';
    const best = usable.sort((a, b) => imageModelScore(b.name) - imageModelScore(a.name))[0];
    this.imageModel = normalizeModelName(best.name);
    return this.imageModel;
  }

  /**
   * One illustration as a data URI, from the image-capable model. Used by the
   * slide kit; the caller keeps the built-in SVG illustration on failure.
   */
  async generateImage({ prompt }) {
    let lastError = null;
    for (let attempt = 0; attempt <= this.retryDelaysMs.length; attempt += 1) {
      try {
        return await this._generateImageOnce({ prompt });
      } catch (error) {
        lastError = error;
        const canRetry = error instanceof AIError && error.retryable;
        if (!canRetry || attempt === this.retryDelaysMs.length) throw error;
        await new Promise((resolve) => setTimeout(resolve, this.retryDelaysMs[attempt]));
      }
    }
    throw lastError;
  }

  async _generateImageOnce({ prompt }) {
    if (!this.apiKey) {
      throw new AIError('Add your Gemini API key first.', { code: 'missing-key' });
    }
    const model = await this.resolveImageModel();
    if (!model) {
      throw new AIError('This API key has no image-generation model available.', {
        code: 'no-image-model',
      });
    }
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    };
    const response = await this.request(`${this.apiBase}/models/${model}:generateContent`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    });
    const data = await safeJson(response);
    if (!response.ok) throw mapHttpError(response.status, data);

    const candidate = data?.candidates?.[0];
    if (!candidate) {
      const blocked = data?.promptFeedback?.blockReason;
      throw new AIError(
        blocked
          ? `The illustration was blocked by Gemini (${blocked}). Try another topic or turn AI illustrations off.`
          : 'Gemini returned no illustration. Try again or turn AI illustrations off.',
        { code: 'no-candidate' }
      );
    }
    const finish = candidate.finishReason;
    if (finish && !['STOP', 'FINISH_REASON_UNSPECIFIED'].includes(finish)) {
      throw new AIError(`Gemini stopped the illustration early (${finish}).`, { code: 'blocked' });
    }
    const imagePart = (candidate.content?.parts || []).find(
      (part) => part.inlineData?.data && /^image\//.test(part.inlineData.mimeType || '')
    );
    if (!imagePart) {
      throw new AIError('Gemini returned no illustration. Try again or turn AI illustrations off.', {
        code: 'no-image',
      });
    }
    return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
  }

  async generateJson({ system, prompt, schema, maxOutputTokens }) {    let lastError = null;
    let jsonRetried = false;
    for (let attempt = 0; attempt <= this.retryDelaysMs.length; attempt += 1) {
      try {
        return await this._generateOnce({ system, prompt, schema, maxOutputTokens });
      } catch (error) {
        lastError = error;
        const canRetry = error instanceof AIError && error.retryable;
        if (!canRetry || attempt === this.retryDelaysMs.length) throw error;
        // Regenerating is expensive: give malformed JSON a single second chance.
        if (error.code === 'bad-json') {
          if (jsonRetried) throw error;
          jsonRetried = true;
        }
        await new Promise((resolve) => setTimeout(resolve, this.retryDelaysMs[attempt]));
      }
    }
    throw lastError;
  }

  async _generateOnce({ system, prompt, schema, maxOutputTokens }) {
    if (!this.apiKey) {
      throw new AIError('Add your Gemini API key first.', { code: 'missing-key' });
    }
    const model = await this.resolveModel();
    const generationConfig = {
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: this.temperature,
      maxOutputTokens: maxOutputTokens || this.maxOutputTokens,
    };
    if (Number.isFinite(this.thinkingBudget)) {
      generationConfig.thinkingConfig = { thinkingBudget: this.thinkingBudget };
    }
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      systemInstruction: { parts: [{ text: system }] },
      generationConfig,
    };

    const url = `${this.apiBase}/models/${model}:generateContent`;
    const send = () =>
      this.request(url, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(body),
      });

    let response = await send();
    let data = await safeJson(response);

    // Some models reject a thinking budget (e.g. Pro requires a minimum).
    // Drop it once and retry instead of failing the whole generation.
    if (
      !response.ok &&
      response.status === 400 &&
      generationConfig.thinkingConfig &&
      /thinking/i.test(apiMessage(data))
    ) {
      delete generationConfig.thinkingConfig;
      response = await send();
      data = await safeJson(response);
    }
    if (!response.ok) throw mapHttpError(response.status, data);

    const candidate = data?.candidates?.[0];
    if (!candidate) {
      const blocked = data?.promptFeedback?.blockReason;
      throw new AIError(
        blocked
          ? `The request was blocked by Gemini (${blocked}). Try rephrasing the topic.`
          : 'Gemini returned no result. Try again.',
        { code: 'no-candidate' }
      );
    }

    const finish = candidate.finishReason;
    if (finish === 'MAX_TOKENS') {
      throw new AIError(
        'The generated plan was cut off (output limit). Try a shorter topic, fewer days, or turn the quiz off.',
        { code: 'truncated' }
      );
    }
    if (finish && !['STOP', 'FINISH_REASON_UNSPECIFIED'].includes(finish)) {
      throw new AIError(
        `Gemini stopped early (${finish}). This usually means the content was filtered. Try rephrasing the topic.`,
        { code: 'blocked' }
      );
    }

    const parts = candidate.content?.parts || [];
    const text = parts
      .filter((part) => !part.thought)
      .map((part) => part.text || '')
      .join('');
    const json = parseJsonLoose(text);
    if (json == null) {
      throw new AIError('The AI response was not valid JSON. Please try again.', {
        code: 'bad-json',
        retryable: true,
      });
    }
    return json;
  }
}
