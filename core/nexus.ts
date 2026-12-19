// One place for calls to Fireworks Nexus: send a system prompt and a text, get the reply and what it cost in time.

/** Raised when the reader cannot be reached: an HTTP error, a network error or a timeout. */
export class ReaderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReaderError';
  }
}

export interface CallInfo {
  /** The model that served the request, as the API reports it. */
  model: string;
  ms: number;
  promptTokens: number | null;
  /** Tokens the model produced, reasoning included. */
  completionTokens: number | null;
  /** The part of those spent on reasoning before the answer, when the API reports it. */
  reasoningTokens: number | null;
  /** Completion tokens divided by the whole request time, so it is a floor on generation speed. */
  tokensPerSecond: number | null;
}

export interface AskOptions {
  apiKey: string;
  /** OpenAI-compatible base URL. */
  baseUrl?: string;
  /** "auto" lets Fireworks Nexus pick the model for the request. */
  model?: string;
  fetch?: typeof fetch;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Finds the JSON object in a model reply, even with reasoning text or a code fence around it. */
export function extractJson(reply: string): unknown {
  const text = reply.replace(/<think>[\s\S]*?<\/think>/g, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('The reply holds no JSON object.');
  return JSON.parse(text.slice(start, end + 1));
}

/** Asks for a JSON reply. No Anthropic or OpenAI key is sent, so Nexus routes to open models only. */
export async function ask(system: string, user: string, opts: AskOptions): Promise<{ reply: string; call: CallInfo }> {
  const doFetch = opts.fetch ?? fetch;
  const url = `${opts.baseUrl ?? 'https://api.fireworks.ai/inference/v1'}/chat/completions`;
  const body: Record<string, unknown> = {
    model: opts.model ?? 'auto',
    temperature: 0,
    // Routed models may reason before they answer, and that reasoning counts against this limit.
    max_tokens: 8000,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    response_format: { type: 'json_object' },
  };
  const send = async () => {
    try {
      return await doFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${opts.apiKey}` },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new ReaderError(`The model call failed: ${(err as Error).message}`);
    }
  };

  const started = performance.now();
  let res = await send();
  if (res.status === 400) {
    // Not every routed model accepts response_format; the prompt alone still asks for JSON.
    delete body.response_format;
    res = await send();
  }
  if (!res.ok) throw new ReaderError(`The model call failed with HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = obj(await res.json());
  const ms = Math.round(performance.now() - started);

  const choice = obj((Array.isArray(data.choices) ? data.choices : [])[0]);
  const reply = str(obj(choice.message).content);
  if (reply === '' && choice.finish_reason === 'length') {
    throw new Error('The model used its whole token limit on reasoning and gave no answer.');
  }
  const usage = obj(data.usage);
  const completionTokens = num(usage.completion_tokens);
  return {
    reply,
    call: {
      model: res.headers.get('x-firerouter-served-model') ?? str(data.model),
      ms,
      promptTokens: num(usage.prompt_tokens),
      completionTokens,
      reasoningTokens: num(obj(usage.completion_tokens_details).reasoning_tokens),
      tokensPerSecond: completionTokens !== null && ms > 0 ? Math.round((completionTokens / ms) * 1000) : null,
    },
  };
}
