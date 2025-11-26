import { tool } from "@openai/agents";
import { z } from "zod";
import { addParticipant } from "../../../../usecases/participants";
import phone from "../../../../schema/phone";

const addParticipantParams = z.object({
    phone: phone.describe("Phone number of the participant being added, in E.164 format."),
    name: z.string().describe("Name of the participant you want to add to the event."),
});

export const addParticipantTool = tool({
    name: "add_participant",
    description:
        "Add a new participant to the current event. This is an admin only command.",
    parameters: addParticipantParams,
    execute: async (input: z.infer<typeof addParticipantParams>) => {
        try {
            const user = await addParticipant(input.name, input.phone);
            return `Participant ${user.name} added successfully.`;
        } catch (e) {
            return `Could not update event. Error: ${e}`;
        }
    },
});