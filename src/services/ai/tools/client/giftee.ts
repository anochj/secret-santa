import { tool } from "@openai/agents";
import { z } from "zod";
import { getGiftee } from "../../../roles";
import phone from "../../../../schema/phone";

const getGifteeParams = z.object({
	phone: phone.describe("Phone number of the participant whose giftee you want to retrieve, in E.164 format."),
});

export const getGifteeTool = tool({
	name: "get_giftee",
	description: "Retrieve the giftee assigned to a participant.",
	parameters: getGifteeParams,
	execute: async (input: z.infer<typeof getGifteeParams>) => {
		try {
			const giftee = await getGiftee(input.phone);
			return `Giftee retrieved. Here is the result: ${JSON.stringify(
				giftee,
				null,
				2,
			)}`;
		} catch (e) {
			return `Could not retrieve the giftee. Error: ${e}`;
		}
	},
});
