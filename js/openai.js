/**
 * OpenAI-compatible chat client.
 *
 * One adapter covers OpenRouter, Groq, xAI Grok and any other service that
 * speaks `POST /chat/completions` with a Bearer key. Structured output
 * degrades gracefully: strict json_schema -> json_object -> prompt-only JSON,
 * because support varies across models and hosts.
 */
import { AIError, RetryingClient, parseJsonLoose, safeJson } from './ai-common.js';
import { toStrictJsonSchema } from './ai-schema.js';

function apiMessage(data) {
  if (typeof data?.error === 'string') return data.error;
  return data?.error?.message || data?.message || '';
}

export function mapOpenAIHttpError(status, data, { label = 'The AI provider' } = {}) {
  const msg = apiMessage(data);
  if (status === 400) {
    if (/api key.*(invalid|not valid|missing)|incorrect api key|invalid api key/i.test(msg)) {
      return new AIError(`Your ${label} API key is not valid. Check it in the API setup panel.`, {
        code: 'invalid-key',
        status,
      });
    }
    return new AIError(`${label} rejected the request: ${msg || 'bad request'}.`, {
      code: 'bad-request',
      status,
    });
  }
  if (status === 401) {
    return new AIError(`Your ${label} API key is not valid. Check it in the API setup panel.`, {
      code: 'invalid-key',
      status,
    });
  }
  if (status === 402) {
    return new AIError(`${label} says this account has no remaining credits.`, {
      code: 'quota',
      status,
    });
  }
  if (status === 403) {
    return new AIError(
      `This API key is not allowed to use ${label}${msg ? ` (${msg})` : ''}. Check its permissions and billing.`,
      { code: 'forbidden', status }
    );
  }
  if (status === 404) {
    return new AIError(
      `The selected ${label} model was not found. Check the model id or reconnect in the API setup panel.`,
      { code: 'model-not-found', status }
    );
  }
  if (status === 429) {
    return new AIError(`${label} rate limit or quota reached. Wait a minute and try again.`, {
      code: 'quota',
      retryable: true,
      status,
    });
  }
  if (status >= 500) {
    return new AIError(`${label} is having problems right now. Retrying may help.`, {
      code: 'server',
      retryable: true,
      status,
    });
  }
  return new AIError(`${label} error (${status}): ${msg || 'unknown error'}.`, { code: 'http', status });
}

const NON_CHAT_MODEL = /embed|whisper|tts|audio|image|dall-e|moderation|transcribe|realtime|rerank|safety|guard|speech|vision|video|canvas|sora|flux|stable-diffusion|sdxl|midjourney/i;

function modelIdOf(model) {
  if (typeof model === 'string') return model;
  return String(model?.id || model?.name || '').replace(/^models\//, '');
}

/** Chat-capable model ids from a provider's /models response. */
export function usableChatModels(models = []) {
  const ids = [];
  for (const model of Array.isArray(models) ? models : []) {
    const id = modelIdOf(model);
    if (!id || NON_CHAT_MODEL.test(id)) continue;
    const output = model?.architecture?.output_modalities;
    if (Array.isArray(output) && output.length && !output.includes('text')) continue;
    ids.push(id);
  }
  return [...new Set(ids)];
}

function isUnstableModel(id) {
  return /preview|experimental|exp\b|beta|alpha/i.test(id);
}

/** Picks a model id using the preset's [regex, points] rules; manual ids win. */
export function pickOpenAIModel(models = [], preset = {}) {
  const ids = usableChatModels(models);
  if (!ids.length) return '';
  const stable = ids.filter((id) => !isUnstableModel(id));
  const pool = stable.length ? stable : ids;
  const rules = Array.isArray(preset.pick) ? preset.pick : [];
  const scored = pool.map((id, index) => {
    let score = 0;
    for (const [pattern, points] of rules) {
      try {
        if (new RegExp(pattern, 'i').test(id)) score += Number(points) || 0;
      } catch {
        /* ignore malformed preset rule */
      }
    }
    return { id, score, index };
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored[0].id;
}

function chatText(message) {
  const content = message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('');
  }
  return '';
}

export function parseChatCompletion(data, { label = 'The AI provider' } = {}) {
  const choice = data?.choices?.[0];
  if (!choice) {
    const msg = apiMessage(data);
    throw new AIError(
      msg ? `${label} returned an error: ${msg}` : `${label} returned no result. Try again.`,
      { code: 'no-candidate' }
    );
  }
  const finish = choice.finish_reason;
  if (finish === 'length') {
    throw new AIError(
      'The generated plan was cut off (output limit). Try a shorter topic, fewer days, or turn the quiz off.',
      { code: 'truncated' }
    );
  }
  if (finish === 'content_filter') {
    throw new AIError(
      `${label} stopped early (content_filter). This usually means the content was filtered. Try rephrasing the topic.`,
      { code: 'blocked' }
    );
  }
  if (finish && !['stop', 'end_turn', 'completed', 'tool_calls'].includes(finish)) {
    throw new AIError(`${label} stopped early (${finish}). This usually means the content was filtered. Try rephrasing the topic.`, {
      code: 'blocked',
    });
  }
  const json = parseJsonLoose(chatText(choice.message));
  if (json == null) {
    throw new AIError('The AI response was not valid JSON. Please try again.', {
      code: 'bad-json',
      retryable: true,
    });
  }
  return json;
}

function isFormatRejection(message = '') {
  return /response_format|response format|json_schema|json schema|structured output|json_object|json mode|schema.*(not supported|unsupported)|not supported.*schema/i.test(
    message
  );
}

export class OpenAIClient extends RetryingClient {
  constructor({
    apiKey,
    model = '',
    apiBase,
    label = 'The AI provider',
    preset = {},
    temperature = 0.7,
    maxOutputTokens = 16384,
    tokenField = 'max_tokens',
    retryDelaysMs = [2000, 5000, 10000],
    requestTimeoutMs = 0,
    fetchImpl,
  } = {}) {
    super({ apiKey, model, retryDelaysMs, requestTimeoutMs, fetchImpl, label });
    this.kind = 'openai';
    this.apiBase = String(apiBase || '').replace(/\/+$/, '');
    this.preset = preset;
    this.temperature = temperature;
    this.maxOutputTokens = maxOutputTokens;
    this.tokenField = tokenField || 'max_tokens';
    this.formatMode = 'json_schema';
  }

  headers() {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.apiKey}`,
    };
  }

  async listModels() {
    const response = await this.request(`${this.apiBase}/models`, {
      headers: this.headers(),
    });
    const data = await safeJson(response);
    if (!response.ok) throw mapOpenAIHttpError(response.status, data, { label: this.label });
    if (Array.isArray(data)) return data;
    return Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
  }

  async resolveModel() {
    if (this.model) return this.model;
    const models = await this.listModels();
    const best = pickOpenAIModel(models, this.preset);
    if (!best) {
      throw new AIError(`No ${this.label} chat model is available for this key.`, { code: 'no-model' });
    }
    this.model = best;
    return best;
  }

  /** Text providers do not generate slide illustrations; the caller falls back. */
  async generateImage() {
    throw new AIError(`${this.label} does not generate images here.`, { code: 'no-image-model' });
  }

  async _generateOnce({ system, prompt, schema, maxOutputTokens }) {
    if (!this.apiKey) {
      throw new AIError(`Add your ${this.label} API key first.`, { code: 'missing-key' });
    }
    const model = await this.resolveModel();
    let includeTemperature = true;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const body = {
        model,
        messages: [
          { role: 'system', content: String(system || '') },
          { role: 'user', content: String(prompt || '') },
        ],
        [this.tokenField]: maxOutputTokens || this.maxOutputTokens,
      };
      if (includeTemperature) body.temperature = this.temperature;
      if (this.formatMode === 'json_schema') {
        body.response_format = {
          type: 'json_schema',
          json_schema: {
            name: 'lesson_kit',
            strict: true,
            schema: toStrictJsonSchema(schema),
          },
        };
      } else if (this.formatMode === 'json_object') {
        body.response_format = { type: 'json_object' };
      }

      const response = await this.request(`${this.apiBase}/chat/completions`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(body),
      });
      const data = await safeJson(response);
      if (!response.ok) {
        const message = apiMessage(data);
        if (
          response.status === 400 &&
          includeTemperature &&
          /temperature/i.test(message) &&
          !isFormatRejection(message)
        ) {
          includeTemperature = false;
          continue;
        }
        if (response.status === 400 && this.formatMode !== 'none' && isFormatRejection(message)) {
          this.formatMode = this.formatMode === 'json_schema' ? 'json_object' : 'none';
          continue;
        }
        throw mapOpenAIHttpError(response.status, data, { label: this.label });
      }
      return parseChatCompletion(data, { label: this.label });
    }
    throw new AIError(`${this.label} rejected the request format. Try another model.`, {
      code: 'bad-request',
    });
  }
}
