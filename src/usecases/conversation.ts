import {
	appendToConversation,
	getConversation,
} from "../services/conversation";
import type { ConversationPart } from "../db/schema";

export async function addToConversation(phone: string, part: ConversationPart) {
	await appendToConversation(phone, part);
	// Return the full conversation for the AI agent
	return getConversation(phone);
}
