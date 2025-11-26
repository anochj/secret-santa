import { participantsTable } from "../db/schema";
import { eq } from "drizzle-orm";
import { db } from "../db/d1";

// Participant Controls
export async function createParticipant(name: string, phone: string) {
	return db
		.insert(participantsTable)
		.values({ name, phone })
		.returning()
		.get();
}

export async function updateParticipant(
	phone: string,
	data: Partial<Omit<typeof participantsTable.$inferInsert, "phone">>,
) {
	const updated = await db
		.update(participantsTable)
		.set(data)
		.where(eq(participantsTable.phone, phone))
		.get();

	return updated;
}

export async function deleteParticipantByPhone(phone: string) {
	await db
		.delete(participantsTable)
		.where(eq(participantsTable.phone, phone))
		.run();
}

export async function getParticipantByPhone(phone: string) {
	const participant = await db
		.select()
		.from(participantsTable)
		.where(eq(participantsTable.phone, phone))
		.get();

	return participant;
}

export async function getAllParticipants() {
	const participants = await db.select().from(participantsTable);
	return participants;
}
