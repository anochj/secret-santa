import { tool } from "@openai/agents";
import { z } from "zod";
import { getCurrentEvent } from "../../../events.js";

export const getEventTool = tool({
    name: "get_event",
    description:
        "Get the current event information including title, venue, date, theme, budget, and additional information. This is an admin only command.",
    parameters: {},
    execute: async () => {
        try {
            const event = await getCurrentEvent();
            if (!event) {
                return "No current event found.";
            }
            return JSON.stringify(event, null, 2);
        } catch (e) {
            return `Could not get event information. Error: ${e}`;
        }
    },
});
