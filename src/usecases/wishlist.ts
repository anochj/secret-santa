import { getParticipantByPhone } from "../services/participants";
import { getTemplate } from "../services/prompts/templating";
import { getSanta } from "../services/roles";
import { updateWishlist } from "../services/wishlist";
import { messageParticipant } from "./messages";

export async function addToWishlist(phone: string, item: string) {
	const giftee = await getParticipantByPhone(phone);
	if (!giftee) {
		throw new Error(`${phone} is not a participant.`);
	}
	const updated = await updateWishlist(
		phone,
		(currentWishlist) => [...currentWishlist, item],
		giftee,
	);
	const santa = await getSanta(phone);
	if (santa) {
		const wishlistMessage = getTemplate("GifteeUpdatedWishlist", {
			GIFTEE_WISHLIST: updated.join(", "),
			GIFTEE_NAME: giftee.name,
		});

		await messageParticipant(santa.phone, wishlistMessage);
	}
	return updated;
}

export async function removeFromWishlist(phone: string, itemIndex: number) {
	const giftee = await getParticipantByPhone(phone);
	if (!giftee) {
		throw new Error(`${phone} is not a participant.`);
	}
	const santa = await getSanta(phone);

	const updated = await updateWishlist(
		phone,
		(currentWishlist) => {
			if (itemIndex < 0 || itemIndex >= currentWishlist.length) {
				throw new Error("Invalid item index");
			}
			return currentWishlist.filter((_, i) => i !== itemIndex);
		},
		giftee,
	);

	if (santa) {
		const wishlistMessage = getTemplate("GifteeUpdatedWishlist", {
			GIFTEE_WISHLIST: updated.join(", "),
			GIFTEE_NAME: giftee.name,
		});

		await messageParticipant(santa.phone, wishlistMessage);
	}
	return updated;
}
