// The agent loop: send the question to Claude with the read-only tools, run each tool call it makes against the
// analysis, send the results back, and stream the final answer. Server-only (uses the API key).
import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import type { InventoryAnalysis } from "@/lib/inventory/analyze";
import { SYSTEM_PROMPT } from "./prompt";
import { runTool, toolDefinitions, type ToolContext } from "./tools";

export const AGENT_MODEL = "claude-opus-5-5";
// A question rarely needs more than 2–3 tool rounds; the cap stops a runaway loop from spending credits.
const MAX_ROUNDS = 6;

export type AgentEvent =
  | { type: "tool"; label: string; ok: boolean }
  | { type: "text"; delta: string }
  | { type: "done"; status: "answered" | "refused" }
  | { type: "error"; message: string };

// Built once: same bytes on every request, so the tools + system prefix can be cached by the API.
const TOOLS: Anthropic.Beta.BetaTool[] = toolDefinitions().map((t) => ({ ...t, eager_input_streaming: true }));
const SYSTEM: Anthropic.Beta.BetaTextBlockParam[] = [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }];

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic()); // reads ANTHROPIC_API_KEY from the server environment

export async function runAgent(
  analysis: InventoryAnalysis,
  userText: string,
  emit: (event: AgentEvent) => void,
  ctx: ToolContext = { value: null },
): Promise<{ status: "answered" | "refused" | "failed"; tools: string[] }> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: userText }];
  const toolsUsed: string[] = [];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const stream = getClient().beta.messages.stream({
      model: AGENT_MODEL,
      max_tokens: 8000,
      // Low effort: short lookups and explanations; keeps answers fast and cheap.
      output_config: { effort: "low" },
      // If the model declines for a safety reason, the API retries on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      tools: TOOLS,
      messages,
    });
    stream.on("text", (delta) => emit({ type: "text", delta }));
    const message = await stream.finalMessage();

    if (message.stop_reason === "refusal") {
      emit({ type: "done", status: "refused" });
      return { status: "refused", tools: toolsUsed };
    }
    const calls = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (calls.length === 0 || message.stop_reason !== "tool_use") {
      emit({ type: "done", status: "answered" });
      return { status: "answered", tools: toolsUsed };
    }

    // Keep the assistant turn exactly as returned (thinking blocks included), then answer every call in one message.
    messages.push({ role: "assistant", content: message.content });
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = calls.map((call) => {
      const out = runTool(analysis, call.name, call.input, ctx);
      toolsUsed.push(out.label);
      emit({ type: "tool", label: out.label, ok: out.ok });
      return out.ok
        ? { type: "tool_result", tool_use_id: call.id, content: JSON.stringify(out.result) }
        : { type: "tool_result", tool_use_id: call.id, content: out.error, is_error: true };
    });
    messages.push({ role: "user", content: results });
  }

  emit({ type: "error", message: "That question needed too many steps. Try asking something more specific." });
  return { status: "failed", tools: toolsUsed };
}
