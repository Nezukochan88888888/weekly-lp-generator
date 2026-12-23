/**
 * AI provider seam.
 *
 * Today: direct Gemini calls with the teacher's own key (BYOK).
 * Later: a server-proxied "powered mode" provider can be returned here when
 * CONFIG.features.poweredMode is on, without changing any caller.
 */
import { GeminiClient } from './gemini.js';

export function createAIProvider({ config, apiKey, model }) {
  if (config.features.poweredMode) {
    throw new Error('Powered mode is not available in this build yet.');
  }
  return new GeminiClient({
    apiKey,
    model: model || config.ai.defaultModel,
    apiBase: config.ai.apiBase,
    requestTimeoutMs: config.ai.requestTimeoutMs,
    thinkingBudget: config.ai.thinkingBudget,
  });
}
