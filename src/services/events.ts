import { db } from "../db/d1.js";
import { env } from "cloudflare:workers";
import { eventsTable } from "../db/schema.js";
import { eq } from "drizzle-orm";

async function getEvent(id: string) {
	const event = await db
		.select()
		.from(eventsTable)
		.where(eq(eventsTable.id, id))
		.get();

	return event;
}

async function updateEvent(
	id: string,
	data: Partial<Omit<typeof eventsTable.$inferInsert, "id">>,
) {
	const [updated] = await db
		.update(eventsTable)
		.set(data)
		.where(eq(eventsTable.id, id))
		.returning();

	return updated;
}

export async function createEvent(
    data: Omit<typeof eventsTable.$inferInsert, "id">,
) {
	const [ created ] = await db
		.insert(eventsTable)
		.values(data)
		.returning();

	return created;
}

export async function getCurrentEvent() {
	const currentEventId = env.CURRENT_EVENT_ID;
	return getEvent(currentEventId);
}

export async function updateCurrentEvent(
	data: Partial<Omit<typeof eventsTable.$inferInsert, "id">>,
) {
	const currentEventId = env.CURRENT_EVENT_ID;
	return updateEvent(currentEventId, data);
}
