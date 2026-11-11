import type { Llm, LlmItem, LlmTool, LlmToolCall } from "../integrations";

/** Enough for "add three things and change my quiet hours", not a runaway loop. */
const MAX_TURNS = 6;

/**
 * Runs the SMS model until it replies with text, executing its tool calls in
 * between. `runTool` is already scoped to the sender by the caller.
 */
export async function runSmsAgent(input: {
  llm: Llm;
  instructions: string;
  message: string;
  tools: LlmTool[];
  /** `turn` changes with each model turn, so callers can snapshot per turn. */
  runTool: (call: LlmToolCall, turn: number) => Promise<string>;
}): Promise<string | null> {
  const items: LlmItem[] = [
    { type: "message", role: "user", text: input.message },
  ];
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const result = await input.llm.runTools({
      job: "sms",
      instructions: input.instructions,
      items,
      tools: input.tools,
    });
    if (result.toolCalls.length === 0) return result.text?.trim() || null;
    for (const call of result.toolCalls) {
      items.push({ type: "tool_call", ...call });
      items.push({
        type: "tool_result",
        callId: call.callId,
        output: await input.runTool(call, turn),
      });
    }
  }
  return null;
}
