import { env, HttpError, isDev } from "../_shared/lib.ts";
export interface Completion {
  json: unknown;
  input: number;
  output: number;
  costMicros: number;
  provider: string;
  model: string;
}
export interface Provider {
  complete(system: string, untrusted: string, schema: object): Promise<Completion>;
}

/** Claude Messages API with structured output. Prices: platform.claude.com, checked 2026-12-20, prompts up to 100k tokens. */
const anthropic: Provider = {
  async complete(system, untrusted, schema) {
    const model = env("AI_MODEL") || "claude-haiku-5-5";
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: AbortSignal.timeout(45_000),
      headers: { "content-type": "application/json", "x-api-key": env("ANTHROPIC_API_KEY"), "anthropic-version": "2026-10-21" },
      body: JSON.stringify({
        model,
        max_tokens: 4000,
        system,
        messages: [{ role: "user", content: `<notice>\n${untrusted.replace(/<\/?notice>/gi, "")}\n</notice>` }],
        output_config: { effort: "low", format: { type: "json_schema", schema } },
      }),
    });
    if (!r.ok) throw new HttpError(502, "ai_failed");
    const d = (await r.json()) as { stop_reason: string; content: { type: string; text?: string }[]; usage: { input_tokens: number; output_tokens: number } };
    if (d.stop_reason !== "end_turn") throw new HttpError(502, "ai_failed");
    return {
      json: JSON.parse(d.content.find((c) => c.type === "text")?.text ?? "null"),
      input: d.usage.input_tokens,
      output: d.usage.output_tokens,
      costMicros: Math.ceil(d.usage.input_tokens * 0.1 + d.usage.output_tokens * 0.5),
      provider: "anthropic",
      model,
    };
  },
};
/** Development stand-in: returns whatever AI_FAKE_OUTPUT holds, so tests can simulate good, wrong and hostile output. */
const fake: Provider = {
  complete: async (_s, text) => {
    const m = /\[\[fake:([\s\S]+?)\]\]/.exec(text);
    return { json: m ? JSON.parse(m[1]!) : null, input: 100, output: 50, costMicros: 35, provider: "fake", model: "fake" };
  },
};
export function provider(): Provider {
  if (isDev() && env("AI_PROVIDER") !== "anthropic") return fake;
  if (env("ANTHROPIC_API_KEY")) return anthropic;
  throw new HttpError(503, "ai_unavailable");
}
