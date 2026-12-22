import { DEFAULT_MODELS, type LlmProvider } from '../config/pricing';
import { llmClient } from './llmClient';
import { judgeOutputSchema, type JudgeOutput } from '../validators/run.validator';

export interface JudgeRequest {
  provider: LlmProvider;
  judgeModel?: string;
  question: string;
  expectedAnswer: string;
  context: string | null;
  actualOutput: string;
  bypassCache?: boolean;
}

const JUDGE_SYSTEM_PROMPT = `You are a strict, impartial LLM evaluation judge.
Compare the candidate's ACTUAL OUTPUT against the EXPECTED ANSWER and POLICY CONTEXT for the given USER QUESTION.

Scoring rubric:
- "score": number from 0.0 to 1.0 representing factual and policy accuracy relative to the expected answer and context.
- "passed": true if the answer satisfies the core policy/requirements of the expected answer without hallucinating; otherwise false (typically score >= 0.7 and not hallucinated).
- "hallucinated": true if the actual output invents unsupported promises, phone numbers, warranties, refund exceptions, payment methods, or contradicts explicit policy statements (especially "not supported" rules in context); otherwise false.
- "reason": concise 1-2 sentence explanation justifying the score, pass/fail, and hallucination decision.

CRITICAL OUTPUT FORMAT:
Return ONLY a single valid JSON object with keys: "score", "passed", "hallucinated", "reason".
Do not include markdown code fences, commentary, or extra keys.`;

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch?.[1]) {
    return fenceMatch[1].trim();
  }
  return trimmed;
}

function extractJsonObject(raw: string): string {
  const cleaned = stripCodeFences(raw);
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

function parseJudgeJson(rawText: string): JudgeOutput | null {
  try {
    const jsonCandidate = extractJsonObject(rawText);
    const parsed: unknown = JSON.parse(jsonCandidate);
    const validated = judgeOutputSchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

function buildJudgeUserPrompt(input: JudgeRequest, strictRetry: boolean): string {
  const contextSection = input.context?.trim()
    ? input.context.trim()
    : '(No additional policy context provided)';

  const retryNote = strictRetry
    ? '\n\nIMPORTANT: Your previous response was not valid JSON. Output ONLY a raw JSON object matching {"score": 0.0, "passed": false, "hallucinated": false, "reason": "..."} with zero extra text.'
    : '';

  return `USER QUESTION:
${input.question}

POLICY CONTEXT:
${contextSection}

EXPECTED ANSWER:
${input.expectedAnswer}

ACTUAL OUTPUT:
${input.actualOutput}${retryNote}`;
}

export async function judgeAnswer(input: JudgeRequest): Promise<JudgeOutput> {
  const model = input.judgeModel?.trim() || DEFAULT_MODELS[input.provider];

  const firstResponse = await llmClient.generate({
    provider: input.provider,
    model,
    systemPrompt: JUDGE_SYSTEM_PROMPT,
    userPrompt: buildJudgeUserPrompt(input, false),
    temperature: 0,
    bypassCache: input.bypassCache ?? false,
  });

  const firstParsed = parseJudgeJson(firstResponse.text);
  if (firstParsed) {
    return firstParsed;
  }

  // Single safe retry with bypassCache=true on malformed JSON
  console.warn('[judge] Malformed judge JSON on first attempt; retrying once...');
  try {
    const retryResponse = await llmClient.generate({
      provider: input.provider,
      model,
      systemPrompt: JUDGE_SYSTEM_PROMPT,
      userPrompt: buildJudgeUserPrompt(input, true),
      temperature: 0,
      bypassCache: true,
    });

    const retryParsed = parseJudgeJson(retryResponse.text);
    if (retryParsed) {
      return retryParsed;
    }
  } catch (error) {
    console.warn('[judge] Retry attempt failed:', error);
  }

  return {
    score: 0,
    passed: false,
    hallucinated: false,
    reason: 'Judge returned invalid JSON after retry.',
  };
}
