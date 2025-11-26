import { getCurrentEvent } from "../services/events";
import { createParticipant } from "../services/participants";
import { sendWelcomeMessage } from "./messages";
import { addParticipantToPairings } from "./pairings";

export async function addParticipant(name: string, phone: string) {
	const user = await createParticipant(name, phone);
    const event = await getCurrentEvent();

    if (event?.welcome_messages_sent) {
        await sendWelcomeMessage(user.phone, user.name);
    }

    if (event?.pairing_complete) {
        const updated = await addParticipantToPairings(user.phone, event);
        return updated;
    }    

    return user;
}
