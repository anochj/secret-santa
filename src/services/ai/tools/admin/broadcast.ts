import { tool } from "@openai/agents";
import { z } from "zod";
import { broadcastMessage } from "../../../../usecases/messages";

const broadcastMessageParams = z.object({
	message: z
		.string()
		.describe("The message you want broadcast to all participants."),
});

export const broadcastMessageTool = tool({
	name: "broadcast_message",
	description:
		"Broadcast a message to all participants. This is a admin only command.",
	parameters: broadcastMessageParams,
	execute: async (input: z.infer<typeof broadcastMessageParams>) => {
		try {
			await broadcastMessage(input.message);
			return `Message broadcasted to all participants.`;
		} catch (e) {
			return `Could not broadcast message. Error: ${e}`;
		}
	},
});
