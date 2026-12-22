export type LlmProvider = 'gemini' | 'mistral';

export interface ModelPricing {
  readonly inputPerMillionUsd: number;
  readonly outputPerMillionUsd: number;
}

export const DEFAULT_MODELS: Readonly<Record<LlmProvider, string>> = Object.freeze({
  gemini: 'gemini-3.8-flash',
  mistral: 'mistral-small-latest',
});

export const MODEL_PRICING: Readonly<Record<string, ModelPricing>> = Object.freeze({
  'gemini-3.8-flash': { inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.4 },
  'gemini-3.5-flash-lite': { inputPerMillionUsd: 0.075, outputPerMillionUsd: 0.3 },
  'gemini-2.5-flash': { inputPerMillionUsd: 0.15, outputPerMillionUsd: 0.6 },
  'gemini-2.5-pro': { inputPerMillionUsd: 1.25, outputPerMillionUsd: 10.0 },
  'gemini-2.0-flash': { inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.4 },
  'mistral-small-latest': { inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.3 },
  'mistral-medium-latest': { inputPerMillionUsd: 0.4, outputPerMillionUsd: 2.0 },
  'mistral-large-latest': { inputPerMillionUsd: 2.0, outputPerMillionUsd: 6.0 },
});

const FALLBACK_PRICING: ModelPricing = Object.freeze({
  inputPerMillionUsd: 0.1,
  outputPerMillionUsd: 0.4,
});

export function getModelPricing(model: string): ModelPricing {
  return MODEL_PRICING[model] ?? FALLBACK_PRICING;
}

export function calculateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const safeInput = Math.max(0, inputTokens);
  const safeOutput = Math.max(0, outputTokens);
  const pricing = getModelPricing(model);

  const rawUsd =
    (safeInput * pricing.inputPerMillionUsd + safeOutput * pricing.outputPerMillionUsd) / 1_000_000;

  return Number(rawUsd.toFixed(6));
}
