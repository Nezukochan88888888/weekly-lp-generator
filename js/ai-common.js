/**
 * Shared AI client plumbing: the error type, loose JSON parsing, and the
 * retrying fetch/cancel/timeout base class used by both the Gemini and the
 * OpenAI-compatible clients.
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

export async function safeJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function parseJsonLoose(text) {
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

export class RetryingClient {
  constructor({
    apiKey = '',
    model = '',
    retryDelaysMs = [2000, 5000, 10000],
    requestTimeoutMs = 0,
    fetchImpl,
    label = 'the AI service',
  } = {}) {
    this.apiKey = String(apiKey || '').trim();
    this.model = model || '';
    this.retryDelaysMs = retryDelaysMs;
    this.requestTimeoutMs = requestTimeoutMs;
    this.label = label;
    this.fetchImpl = fetchImpl || ((...args) => fetch(...args));
    this.activeController = null;
  }

  headers() {
    return { 'Content-Type': 'application/json' };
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
          new AIError(`${this.label} took too long to respond. Check your connection and try again.`, {
            code: 'timeout',
          })
        );
      }, timeoutMs);
    });

    try {
      return await Promise.race([fetchPromise, timeoutPromise]);
    } catch (error) {
      if (timedOut) {
        throw new AIError(`${this.label} took too long to respond. Check your connection and try again.`, {
          code: 'timeout',
        });
      }
      if (error?.name === 'AbortError' || controller.signal.aborted) {
        throw new AIError('Generation was cancelled.', { code: 'cancelled' });
      }
      if (error instanceof AIError) throw error;
      throw new AIError(
        `Could not reach ${this.label} (${error?.message || 'network error'}). Check your connection and try again.`,
        { code: 'network' }
      );
    } finally {
      if (timer) clearTimeout(timer);
      if (this.activeController === controller) this.activeController = null;
    }
  }

  async generateJson({ system, prompt, schema, maxOutputTokens }) {
    let lastError = null;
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
}
