// POST /api/agent: one question to the Inventory Agent, answered as a stream of JSON lines (tool used, text delta,
// done/error) for the panel. Requires a session; data is read with the user's session (RLS); each question is
// recorded in agent_questions, which also enforces the hourly limit per user.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { userMessage } from "@/lib/agent/prompt";
import { runAgent, type AgentEvent } from "@/lib/agent/run";
import { getCurrentUser } from "@/lib/auth";
import { getInventoryAnalysis, getInventoryData } from "@/lib/data/inventory";
import { getValueSummary } from "@/lib/data/value";
import { createClient } from "@/lib/supabase/server";

const HOURLY_LIMIT = 30;

const body = z.object({
  question: z.string().trim().min(1, "Ask a question.").max(500, "Keep the question under 500 characters."),
  page: z.object({
    path: z.string().max(200).regex(/^\/[\w\-/]*$/),
    sku: z.string().trim().max(40).optional(),
    supplier: z.string().trim().max(40).optional(),
  }),
  // Earlier turns as plain text (the panel keeps them); only the last few are sent.
  history: z.array(z.object({ question: z.string().max(500), answer: z.string().max(4000) })).max(4).default([]),
});

const json = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return json(401, "Sign in to use the agent.");
  if (!process.env.ANTHROPIC_API_KEY) return json(503, "The agent isn't configured on this server.");

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, parsed.error.issues[0]?.message ?? "Invalid request.");
  const { question, page, history } = parsed.data;

  const supabase = await createClient();
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from("agent_questions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", since);
  if ((count ?? 0) >= HOURLY_LIMIT) return json(429, `You've reached ${HOURLY_LIMIT} questions this hour. Try again later.`);

  const { data: row, error: insertError } = await supabase
    .from("agent_questions")
    .insert({ user_id: user.id, question, page: page.path })
    .select("id")
    .single();
  if (insertError || !row) return json(500, "Could not start the question. Try again.");

  // The Analytics value is stored, so this is normally one extra row; without it the ROI tool says it's unavailable.
  const [analysis, value] = await Promise.all([getInventoryAnalysis(), getValueSummary().catch(() => null)]);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: AgentEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      let outcome: { status: "answered" | "refused" | "failed"; tools: string[] } = { status: "failed", tools: [] };
      try {
        outcome = await runAgent(analysis, userMessage(question, page, history, (await getInventoryData()).settings), emit, { value });
      } catch (err) {
        emit({ type: "error", message: errorMessage(err) });
        console.error("agent error", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
      } finally {
        await supabase.from("agent_questions").update({ status: outcome.status, tools: outcome.tools }).eq("id", row.id);
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}

function errorMessage(err: unknown) {
  if (err instanceof Anthropic.RateLimitError) return "The AI service is busy. Try again in a minute.";
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return "The agent's API key isn't valid. Tell the admin.";
  }
  if (err instanceof Anthropic.BadRequestError && /credit/i.test(err.message)) return "The agent is out of API credits. Tell the admin.";
  if (err instanceof Anthropic.APIError) return "The AI service had a problem. Try again.";
  return "Something went wrong. Try again.";
}
