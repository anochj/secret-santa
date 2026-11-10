import OpenAI from "openai";
import { zodResponsesFunction, zodTextFormat } from "openai/helpers/zod";
import type { ResponseInputItem } from "openai/resources/responses/responses";
import type { Llm, LlmItem, LlmJob } from "./types";

function toInput(item: LlmItem): ResponseInputItem {
  switch (item.type) {
    case "message":
      return { role: item.role, content: item.text };
    case "tool_call":
      return {
        type: "function_call",
        call_id: item.callId,
        name: item.name,
        arguments: item.arguments,
      };
    case "tool_result":
      return {
        type: "function_call_output",
        call_id: item.callId,
        output: item.output,
      };
  }
}

export function createOpenAiLlm(config: {
  apiKey: string;
  models: Record<LlmJob, string>;
}): Llm {
  const client = new OpenAI({ apiKey: config.apiKey });
  return {
    async generateObject({ job, name, instructions, input, schema }) {
      const response = await client.responses.parse({
        model: config.models[job],
        instructions,
        input,
        text: { format: zodTextFormat(schema, name) },
        // Family conversations: don't keep them on OpenAI's side.
        store: false,
      });
      if (!response.output_parsed) {
        throw new Error(`LLM returned no ${name} object`);
      }
      // Parse again so the caller's schema (defaults, refinements) has the last word.
      return schema.parse(response.output_parsed);
    },

    async runTools({ job, instructions, items, tools }) {
      const response = await client.responses.create({
        model: config.models[job],
        instructions,
        input: items.map(toInput),
        tools: tools.map((tool) =>
          zodResponsesFunction({
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          }),
        ),
        store: false,
      });
      const toolCalls = response.output.flatMap((item) =>
        item.type === "function_call"
          ? [
              {
                callId: item.call_id,
                name: item.name,
                arguments: item.arguments,
              },
            ]
          : [],
      );
      return { text: response.output_text || null, toolCalls };
    },
  };
}
