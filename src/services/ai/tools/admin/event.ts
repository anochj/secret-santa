import { tool } from "@openai/agents";
import { z } from "zod";
import { updateCurrentEvent } from "../../../events.js";

const updateEventParams = z.object({
	title: z.string().optional().describe("The title/name of the event."),
	venue: z.string().optional().describe("The venue/location of the event."),
	date: z.string().optional().describe("The date of the event."),
	theme: z.string().optional().describe("The theme of the event."),
	budget: z.number().optional().describe("The budget for gifts in dollars."),
	information: z
		.string()
		.optional()
		.describe("Additional information about the event."),
});

export const updateEventTool = tool({
	name: "update_event",
	description:
		"Update the current event information. You can update one or more fields: title, venue, date, theme, budget, or additional information. This is an admin only command.",
	parameters: updateEventParams,
	execute: async (input: z.infer<typeof updateEventParams>) => {
		try {
			const updated = await updateCurrentEvent(input);
			return JSON.stringify(updated, null, 2);
		} catch (e) {
			return `Could not update event. Error: ${e}`;
		}
	},
});
