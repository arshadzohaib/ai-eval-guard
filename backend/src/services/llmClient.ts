import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { GoogleGenAI } from '@google/genai';
import { Mistral } from '@mistralai/mistralai';
import { redis } from '../cache/redis';
import { env } from '../config/env';
import { calculateCostUsd, DEFAULT_MODELS, type LlmProvider } from '../config/pricing';
import { AppError } from '../middleware/errorHandler';

export interface LlmGenerateRequest {
  provider: LlmProvider;
  model?: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  bypassCache?: boolean;
}

export interface LlmGenerateResponse {
  text: string;
  provider: LlmProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  costUsd: number;
  cached: boolean;
}

interface CachedLlmPayload {
  text: string;
  provider: LlmProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

interface ProviderRawResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

const CACHE_TTL_SECONDS = 86_400; // 24 hours
const DEFAULT_TEMPERATURE = 0.2;
const MAX_TRANSIENT_RETRIES = 2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getTransientRetryDelayMs(error: unknown, attempt: number): number | null {
  const message = error instanceof Error ? error.message : String(error);
  const isTransient =
    message.includes('429') ||
    message.includes('503') ||
    message.includes('RESOURCE_EXHAUSTED') ||
    message.includes('UNAVAILABLE') ||
    message.includes('rate limit');

  if (!isTransient) {
    return null;
  }

  const retryMatch = message.match(/retryDelay["']?\s*[:=]\s*["']?(\d+)s/i);
  if (retryMatch?.[1]) {
    const parsedSeconds = Number(retryMatch[1]);
    if (Number.isFinite(parsedSeconds) && parsedSeconds > 0) {
      return Math.min((parsedSeconds + 1) * 1000, 35_000);
    }
  }

  return Math.min(15_000 * attempt, 35_000);
}

async function withTransientRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      const delayMs =
        attempt <= MAX_TRANSIENT_RETRIES ? getTransientRetryDelayMs(error, attempt) : null;
      if (delayMs === null) {
        throw error;
      }
      console.warn(
        `[llmClient] Transient error on ${label} (attempt ${attempt}/${MAX_TRANSIENT_RETRIES}); retrying in ${delayMs}ms...`,
      );
      await sleep(delayMs);
    }
  }
}

let geminiClient: GoogleGenAI | null = null;
let mistralClient: Mistral | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY || env.GEMINI_API_KEY === 'your_gemini_api_key_here') {
    throw new AppError(502, 'Gemini API key is not configured on the server');
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return geminiClient;
}

function getMistralClient(): Mistral {
  if (!env.MISTRAL_API_KEY || env.MISTRAL_API_KEY === 'your_mistral_api_key_here') {
    throw new AppError(502, 'Mistral API key is not configured on the server');
  }
  if (!mistralClient) {
    mistralClient = new Mistral({ apiKey: env.MISTRAL_API_KEY });
  }
  return mistralClient;
}

function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

function buildCacheKey(params: {
  provider: LlmProvider;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
}): string {
  const hash = crypto.createHash('sha256').update(JSON.stringify(params)).digest('hex');
  return `llm:cache:${hash}`;
}

async function readFromCache(cacheKey: string): Promise<CachedLlmPayload | null> {
  try {
    const raw = await redis.get(cacheKey);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<CachedLlmPayload>;
    if (
      typeof parsed.text === 'string' &&
      (parsed.provider === 'gemini' || parsed.provider === 'mistral') &&
      typeof parsed.model === 'string' &&
      typeof parsed.inputTokens === 'number' &&
      typeof parsed.outputTokens === 'number' &&
      typeof parsed.costUsd === 'number'
    ) {
      return parsed as CachedLlmPayload;
    }
    return null;
  } catch (error) {
    console.warn('[llmClient] Redis cache read failed; continuing without cache:', error);
    return null;
  }
}

async function writeToCache(cacheKey: string, payload: CachedLlmPayload): Promise<void> {
  try {
    await redis.set(cacheKey, JSON.stringify(payload), 'EX', CACHE_TTL_SECONDS);
  } catch (error) {
    console.warn('[llmClient] Redis cache write failed:', error);
  }
}

async function callGemini(
  model: string,
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
): Promise<ProviderRawResult> {
  const ai = getGeminiClient();

  try {
    const response = await withTransientRetry(`gemini:${model}`, () =>
      ai.models.generateContent({
        model,
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          temperature,
        },
      }),
    );

    const text = response.text ?? '';
    const inputTokens =
      response.usageMetadata?.promptTokenCount ?? estimateTokens(`${systemPrompt}\n${userPrompt}`);
    const outputTokens =
      response.usageMetadata?.candidatesTokenCount ?? estimateTokens(text);

    return { text, inputTokens, outputTokens };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : 'Unknown Gemini SDK error';
    throw new AppError(502, 'Gemini provider request failed', {
      provider: 'gemini',
      model,
      reason: message,
    });
  }
}

function extractMistralText(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((chunk) => {
        if (typeof chunk === 'string') {
          return chunk;
        }
        if (
          typeof chunk === 'object' &&
          chunk !== null &&
          'text' in chunk &&
          typeof (chunk as { text: unknown }).text === 'string'
        ) {
          return (chunk as { text: string }).text;
        }
        return '';
      })
      .join('');
  }
  return '';
}

async function callMistral(
  model: string,
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
): Promise<ProviderRawResult> {
  const client = getMistralClient();

  try {
    const response = await withTransientRetry(`mistral:${model}`, () =>
      client.chat.complete({
        model,
        temperature,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    );

    const rawContent = response.choices?.[0]?.message?.content;
    const text = extractMistralText(rawContent);
    const inputTokens =
      response.usage?.promptTokens ?? estimateTokens(`${systemPrompt}\n${userPrompt}`);
    const outputTokens = response.usage?.completionTokens ?? estimateTokens(text);

    return { text, inputTokens, outputTokens };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : 'Unknown Mistral SDK error';
    throw new AppError(502, 'Mistral provider request failed', {
      provider: 'mistral',
      model,
      reason: message,
    });
  }
}

export async function generate(request: LlmGenerateRequest): Promise<LlmGenerateResponse> {
  const model = request.model?.trim() || DEFAULT_MODELS[request.provider];
  const temperature = request.temperature ?? DEFAULT_TEMPERATURE;
  const bypassCache = request.bypassCache ?? false;

  const cacheKey = buildCacheKey({
    provider: request.provider,
    model,
    systemPrompt: request.systemPrompt,
    userPrompt: request.userPrompt,
    temperature,
  });

  const startedAt = performance.now();

  if (!bypassCache) {
    const cached = await readFromCache(cacheKey);
    if (cached) {
      const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
      return {
        ...cached,
        latencyMs,
        cached: true,
      };
    }
  }

  const rawResult =
    request.provider === 'gemini'
      ? await callGemini(model, request.systemPrompt, request.userPrompt, temperature)
      : await callMistral(model, request.systemPrompt, request.userPrompt, temperature);

  const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
  const costUsd = calculateCostUsd(model, rawResult.inputTokens, rawResult.outputTokens);

  const cachePayload: CachedLlmPayload = {
    text: rawResult.text,
    provider: request.provider,
    model,
    inputTokens: rawResult.inputTokens,
    outputTokens: rawResult.outputTokens,
    costUsd,
  };

  await writeToCache(cacheKey, cachePayload);

  return {
    ...cachePayload,
    latencyMs,
    cached: false,
  };
}

export const llmClient = {
  generate,
};
