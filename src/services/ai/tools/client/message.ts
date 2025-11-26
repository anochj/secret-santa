import { tool } from "@openai/agents";
import { z } from "zod";
import { messageGiftee, messageSanta } from "../../../../usecases/messages";
import phone from "../../../../schema/phone";

const messageSantaParams = z.object({
	phone: phone
		.describe(
			"Phone number of the participant whose santa you want to message. Must be in E.164 format.",
		),
	message: z
		.string()
		.describe(
			"The message you want to send to the santa. Should be paraphrased into the 3rd person to avoid revealing identities.",
		),
});

export const messageSantaTool = tool({
	name: "message_santa",
	description: "Send a message to the santa assigned to a participant.",
	parameters: messageSantaParams,
	execute: async (input: z.infer<typeof messageSantaParams>) => {
		try {
			await messageSanta(input.phone, input.message);
			return `Message sent to santa.`;
		} catch (e) {
			return `Could not send message to santa. Error: ${e}`;
		}
	},
});

const messageGifteeParams = z.object({
	phone: phone
		.describe(
			"Phone number of the participant whose giftee you want to message. Must be in E.164 format.",
		),
	message: z
		.string()
		.describe(
			"The message you want to send to the giftee. Should be paraphrased into the 3rd person to avoid revealing identities.",
		),
});

export const messageGifteeTool = tool({
	name: "message_giftee",
	description: "Send a message to the giftee assigned to a participant.",
	parameters: messageGifteeParams,
	execute: async (input: z.infer<typeof messageGifteeParams>) => {
		try {
			await messageGiftee(input.phone, input.message);
			return `Message sent to giftee.`;
		} catch (e) {
			return `Could not send message to giftee. Error: ${e}`;
		}
	},
});
