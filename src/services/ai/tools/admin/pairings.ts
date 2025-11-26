import { tool } from "@openai/agents";
import { pushPairings } from "../../../../usecases/pairings";

export const pushPairingsTool = tool({
    name: "push_pairings",
    description:
        "Start pairing everyone together and send notifications to everyone. This is an admin only command. Ask for confirmation before executing.",
    parameters: {},
    execute: async () => {
        try {
            await pushPairings();
            return `Pairings pushed successfully.`;
        } catch (e) {
            return `Could not push pairings. Error: ${e}`;
        }
    },
});
