import { messageParticipant } from "./messages";
import { getAllParticipants } from "../services/participants";
import { getCurrentEvent } from "../services/events";
import { participantsTable, eventsTable } from "../db/schema";
import { getTemplate } from "../services/prompts/templating";
import { db } from "../db/d1";
import { eq } from "drizzle-orm";
import { env } from "cloudflare:workers";

function shuffled<T>(arr: T[]): T[] {
	const array = [...arr];
	for (let i = array.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		const temp = array[i];
		// biome-ignore lint: array access is safe within bounds
		array[i] = array[j]!;
		// biome-ignore lint: array access is safe within bounds
		array[j] = temp!;
	}
	return array;
}

export function createPairings<T>(participants: T[]): Map<T, T> {
	if (participants.length < 2) {
		throw new Error("At least two participants are required for pairings.");
	}

	const s = shuffled(participants);
	const n = s.length;
	const pairings = new Map<T, T>();

	for (let i = 0; i < n; i++) {
		// biome-ignore lint: array access is safe within bounds
		pairings.set(s[i]!, s[(i + 1) % n]!); // last wraps to first
	}

	return pairings;
}

export async function pushPairings() {
	const participants = await getAllParticipants();
	const pairings = createPairings(participants);

	// Build all update queries for atomic batch execution
	const updateQueries = [];

	for (const [santa, giftee] of pairings.entries()) {
		updateQueries.push(
			db
				.update(participantsTable)
				.set({
					gifteeName: giftee.name,
					gifteePhone: giftee.phone,
				})
				.where(eq(participantsTable.phone, santa.phone)),
		);
	}

	// Add event update to the batch
	const currentEventId = env.CURRENT_EVENT_ID;
	updateQueries.push(
		db
			.update(eventsTable)
			.set({ pairing_complete: true })
			.where(eq(eventsTable.id, currentEventId)),
	);

	// Execute all updates atomically using D1 batch
	// biome-ignore lint: batch accepts the query array
	await db.batch(updateQueries as any);

	// Send notifications after successful DB update (non-transactional, best-effort)
	const notificationTasks: Promise<void>[] = [];
	for (const [santa, giftee] of pairings.entries()) {
		notificationTasks.push(sendGifteeNotification(santa, giftee));
	}
	await Promise.allSettled(notificationTasks);
}

async function sendGifteeNotification(
	santa: { phone: string; name: string; gifteePhone?: string | null },
	giftee: { phone: string; name: string; wishlist: string[] | null },
) {
	let wishlistText = "";
	if (giftee.wishlist && giftee.wishlist.length > 0) {
		wishlistText = getTemplate("GifteeWishlist", {
			GIFTEE_NAME: giftee.name,
			GIFTEE_WISHLIST: giftee.wishlist.join(", "),
		});
	}

	if (santa.gifteePhone) {
		const body = getTemplate("GifteeReassignment", {
			GIFTEE_NAME: giftee.name,
			GIFTEE_WISHLIST: wishlistText,
			NAME: santa.name,
		});
		await messageParticipant(santa.phone, body);
		return;
	}

	const body = getTemplate("GifteeAssignment", {
		GIFTEE_NAME: giftee.name,
		GIFTEE_WISHLIST: wishlistText,
		NAME: santa.name,
	});

	await messageParticipant(santa.phone, body);
}

export async function addParticipantToPairings(
	phone: string,
	event?: typeof eventsTable.$inferSelect | null,
) {
	const currentEvent = event ?? (await getCurrentEvent());

	if (!currentEvent?.pairing_complete) {
		throw new Error(
			"Pairings have not been completed yet. Try to push pairings first.",
		);
	}

	const participants = await getAllParticipants();

	// New participant C
	const c = participants.find((p) => p.phone === phone);
	if (!c) {
		throw new Error(`No participant with phone: ${phone}`);
	}

	// Do not let someone be spliced twice
	if (c.gifteePhone) {
		throw new Error("This participant already has a giftee.");
	}

	const alreadyGiftee = participants.find((p) => p.gifteePhone === c.phone);
	if (alreadyGiftee) {
		throw new Error(
			"This participant is already someone's giftee. Cannot insert again.",
		);
	}

	// Pick A from people who already have a giftee and are not C
	const eligibleSantas = participants.filter(
		(p) => p.phone !== c.phone && p.gifteePhone,
	);

	if (eligibleSantas.length === 0) {
		throw new Error("No eligible santas to reassign from.");
	}

	const a = eligibleSantas[
		Math.floor(Math.random() * eligibleSantas.length)
	] as typeof participantsTable.$inferSelect;

	// B is whoever A was originally gifting to
	const b = participants.find((p) => p.phone === a.gifteePhone);
	if (!b) {
		throw new Error(
			"Inconsistent pairing state. Selected santa has no valid giftee.",
		);
	}

	// Execute both updates atomically using D1 batch
	await db.batch([
		db
			.update(participantsTable)
			.set({ gifteeName: c.name, gifteePhone: c.phone })
			.where(eq(participantsTable.phone, a.phone)),
		db
			.update(participantsTable)
			.set({ gifteeName: b.name, gifteePhone: b.phone })
			.where(eq(participantsTable.phone, c.phone)),
	]);

	// Send notifications after successful DB update (best-effort)
	await Promise.allSettled([
		sendGifteeNotification(a, c),
		sendGifteeNotification({ ...c, gifteePhone: null }, b), // c was just added, no previous giftee
	]);

	return {
		...c,
		gifteePhone: b.phone,
		gifteeName: b.name,
	};
}
