import {
	Agent,
	OpenAIProvider,
	setDefaultOpenAIClient,
	setOpenAIAPI,
} from "@openai/agents";
import { env } from "cloudflare:workers";
import { OpenAI } from "openai";
import clientTools from "./tools/client/index";
import adminTools from "./tools/admin/index";
import { getUserSystemPrompt } from "../prompts/templating";
import type { participantsTable } from "../../db/schema";

const openaiClient = new OpenAI({
	apiKey: env.LLM_API_KEY,
	baseURL: env.LLM_BASE_URL,
});

export const modelProvider = new OpenAIProvider({
	openAIClient: openaiClient,
});

setDefaultOpenAIClient(openaiClient);
setOpenAIAPI("chat_completions");

export async function getAgent(
	participant: typeof participantsTable.$inferSelect,
) {
	const tools = participant.isAdmin
		? [...clientTools, ...adminTools]
		: clientTools;
	const instructions = await getUserSystemPrompt(participant);

	const agent = new Agent({
		name: "Assistant",
		instructions,
		model: env.LLM_MODEL_NAME,
		tools: tools,
	});

	return agent;
}
