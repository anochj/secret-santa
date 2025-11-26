import { sendTwilioMessage } from "../services/messages";
import { addToConversation } from "./conversation";
import { getGiftee, getSanta } from "../services/roles";
import {
	getAllParticipants,
	getParticipantByPhone,
} from "../services/participants";
import { getTemplate } from "../services/prompts/templating";
import type { participantsTable } from "../db/schema";

export async function messageParticipant(to: string, body: string) {
	try {
		await sendTwilioMessage(to, body);
		await addToConversation(to, { role: "assistant", content: body });
	} catch (e) {
		console.error("Failed to send message via Twilio", e);
	}
}

export async function messageSanta(
	phone: string,
	body: string,
	santa?: typeof participantsTable.$inferSelect | null,
) {
	const santaUser = santa ?? (await getSanta(phone));
	if (santaUser) {
		await messageParticipant(santaUser.phone, body);
	}
}

export async function messageGiftee(
	phone: string,
	body: string,
	participant?: typeof participantsTable.$inferSelect | null,
) {
	const giftee = await getGiftee(phone, participant);
	if (giftee) {
		await messageParticipant(giftee.phone, body);
	}
}

export async function broadcastMessage(body: string) {
	const participants = await getAllParticipants();

	await Promise.all(
		participants.map(async (participant) => {
			await messageParticipant(participant.phone, body);
		}),
	);
}

export async function sendWelcomeMessage(phone: string, name?: string) {
	if (!name) {
		const participant = await getParticipantByPhone(phone);
		name = participant?.name as string;
	}

	const welcomeMessage = getTemplate("Welcome", { NAME: name });
	await messageParticipant(phone, welcomeMessage);
}
