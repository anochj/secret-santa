import { participantsTable, type ConversationPart } from "../db/schema";
import { eq, sql } from "drizzle-orm";
import { db } from "../db/d1";

export async function getConversation(phone: string) {
	const participant = await db
		.select()
		.from(participantsTable)
		.where(eq(participantsTable.phone, phone))
		.get();

	return participant?.conversation ?? [];
}

export async function updateConversation(
	phone: string,
	conversation: ConversationPart[],
) {
	const updatedUsers = await db
		.update(participantsTable)
		.set({
			conversation,
		})
		.where(eq(participantsTable.phone, phone))
		.returning()
		.execute();

	const updatedUser = updatedUsers[0];
	return updatedUser?.conversation ?? [];
}

export async function appendToConversation(
	phone: string,
	part: ConversationPart,
) {
	// Use SQL json_insert/json_array_append for atomic operation
	// SQLite stores JSON as text, so we append to the array atomically
	const updatedUsers = await db
		.update(participantsTable)
		.set({
			conversation: sql`json_insert(
				COALESCE(${participantsTable.conversation}, '[]'),
				'$[' || json_array_length(COALESCE(${participantsTable.conversation}, '[]')) || ']',
				json(${JSON.stringify(part)})
			)`,
		})
		.where(eq(participantsTable.phone, phone))
		.returning()
		.execute();

	const updatedUser = updatedUsers[0];
	return updatedUser?.conversation ?? [];
}
