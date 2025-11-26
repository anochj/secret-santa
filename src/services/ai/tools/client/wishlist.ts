import { tool } from "@openai/agents";
import { z } from "zod";
import {
	addToWishlist,
	removeFromWishlist,
} from "../../../../usecases/wishlist";
import phone from "../../../../schema/phone";

const addToWishlistParams = z.object({
	phone: phone
		.describe(
			"Phone number of the participant in E.164 format. This identifies whose wishlist to update.",
		),
	item: z.string().describe("The item you want to add to the wishlist."),
});

export const addToWishlistTool = tool({
	name: "add_to_wishlist",
	description: "Add an item to a participant's wishlist.",
	parameters: addToWishlistParams,
	execute: async (input: z.infer<typeof addToWishlistParams>) => {
		try {
			const updatedWishlist = await addToWishlist(input.phone, input.item);
			return `Wishlist updated. Here is the updated list: ${JSON.stringify(
				updatedWishlist,
				null,
				2,
			)}`;
		} catch (e) {
			return `Could not update the wishlist. Error: ${e}`;
		}
	},
});

const removeFromWishlistParams = z.object({
	phone: phone
		.describe(
			"Phone number of the participant in E.164 format. This identifies whose wishlist to update.",
		),
	index: z
		.number()
		.min(0)
		.describe("The index of the item you want to remove from the wishlist."),
});

export const removeFromWishlistTool = tool({
	name: "remove_from_wishlist",
	description: "Remove an item from a participant's wishlist.",
	parameters: removeFromWishlistParams,
	execute: async (input: z.infer<typeof removeFromWishlistParams>) => {
		try {
			const updatedWishlist = await removeFromWishlist(
				input.phone,
				input.index,
			);
			return `Wishlist updated. Here is the updated list: ${JSON.stringify(
				updatedWishlist,
				null,
				2,
			)}`;
		} catch (e) {
			return `Could not update the wishlist. Error: ${e}`;
		}
	},
});
