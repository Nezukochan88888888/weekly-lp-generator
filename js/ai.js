/**
 * AI provider factory.
 *
 * - `gemini` uses the native Gemini REST client.
 * - Every other preset in config.PROVIDERS is OpenAI-compatible and uses the
 *   shared OpenAIClient (OpenRouter, Groq, xAI Grok, ...).
 * - A future server-proxied "powered mode" provider can be returned here
 *   without changing any caller.
 */
import { DEFAULT_PROVIDER, PROVIDERS } from './config.js';
import { GeminiClient } from './gemini.js';
import { OpenAIClient } from './openai.js';

/** Known provider preset, falling back to Gemini for missing/unknown ids. */
export function providerPreset(providerId) {
  return PROVIDERS[providerId] || PROVIDERS[DEFAULT_PROVIDER];
}

export function providerIds() {
  return Object.keys(PROVIDERS);
}

export function createAIProvider({ config, providerId, apiKey, model, fetchImpl } = {}) {
  if (config?.features?.poweredMode) {
    throw new Error('Powered mode is not available in this build yet.');
  }
  const id = PROVIDERS[providerId] ? providerId : config?.ai?.provider || DEFAULT_PROVIDER;
  const preset = providerPreset(id);
  const ai = config?.ai || {};

  if (preset.kind === 'openai') {
    return new OpenAIClient({
      apiKey,
      model,
      apiBase: preset.apiBase,
      label: preset.label,
      preset,
      temperature: preset.temperature ?? ai.temperature ?? 0.7,
      maxOutputTokens: preset.maxOutputTokens ?? ai.maxOutputTokens ?? 16384,
      tokenField: preset.tokenField || 'max_tokens',
      retryDelaysMs: ai.retryDelaysMs,
      requestTimeoutMs: ai.requestTimeoutMs,
      fetchImpl,
    });
  }

  return new GeminiClient({
    apiKey,
    model: model || ai.defaultModel,
    apiBase: ai.apiBase,
    temperature: ai.temperature,
    maxOutputTokens: ai.maxOutputTokens,
    retryDelaysMs: ai.retryDelaysMs,
    requestTimeoutMs: ai.requestTimeoutMs,
    thinkingBudget: ai.thinkingBudget,
    fetchImpl,
  });
}
