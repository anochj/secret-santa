import { participantsTable } from "../db/schema";
import { eq } from "drizzle-orm";
import { db } from "../db/d1";
import { getParticipantByPhone } from "./participants";

export async function getWishlist(
	phone: string,
	participant?: typeof participantsTable.$inferSelect | null,
) {
	const user = participant ?? await getParticipantByPhone(phone);
	if (!user) {
		throw new Error(`${phone} is not a participant.`);
	}
	return user.wishlist;
}

export async function setWishlist(phone: string, wishlist: string[]) {
	return db
		.update(participantsTable)
		.set({ wishlist })
		.where(eq(participantsTable.phone, phone))
		.returning()
		.execute();
}

export async function updateWishlist(
	phone: string,
	updateFn: (currentWishlist: string[]) => string[],
	participant?: typeof participantsTable.$inferSelect | null,
) {
	const currentWishlist = await getWishlist(phone, participant);
	// Initialize empty wishlist if null
	const safeWishlist = currentWishlist ?? [];

	const updatedWishlist = updateFn(safeWishlist);
	const [updatedUser] = await db
		.update(participantsTable)
		.set({ wishlist: updatedWishlist })
		.where(eq(participantsTable.phone, phone))
		.returning()
		.execute();

	return updatedUser?.wishlist ?? [];
}
