import type { participantsTable } from "../../db/schema";
import { getCurrentEvent } from "../events";
import { getParticipantByPhone } from "../participants";
import SystemPrompt from "./system-prompt.md";
import templates from "./templates";

export function fillTemplate(
	prompt: string,
	variables: Record<string, string | null | undefined>,
) {
	for (const [match, value] of Object.entries(variables)) {
		const pattern = new RegExp(`{{\\s*${match}\\s*}}`, "g");
		prompt = prompt.replace(pattern, value ?? "Not set.");
	}
	return prompt;
}

export function getTemplate<TName extends keyof typeof templates>(
	name: TName,
	variables: Record<(typeof templates)[TName]["variables"][number], string>,
) {
	const { template } = templates[name];
	if (!template) {
		throw new Error(`Template ${name} not found.`);
	}

	return fillTemplate(template, variables);
}

export async function getUserSystemPrompt(
	participantInfo: typeof participantsTable.$inferSelect,
) {
	const eventInformation = await getCurrentEvent();
	const gifteeInformation = participantInfo.gifteePhone
		? await getParticipantByPhone(participantInfo.gifteePhone)
		: ({} as Partial<typeof participantsTable.$inferSelect>);

	const configuredPrompt = fillTemplate(SystemPrompt, {
		// Setting venue information
		BUDGET: eventInformation?.budget
			? `${eventInformation?.budget}`
			: "Not set",
		DATE: eventInformation?.date ?? "TBD",
		VENUE: eventInformation?.venue,
		THEME: eventInformation?.theme,
		OTHER_INFO: eventInformation?.information,

		// Setting user information
		NAME: participantInfo.name,
		PHONE_NUMBER: participantInfo.phone,
		WISHLIST: participantInfo.wishlist?.join(", "),
		IS_ADMIN: participantInfo.isAdmin ? "Yes" : "No",

		// Setting giftee information
		GIFTEE_PHONE: participantInfo.gifteePhone,
		GIFTEE_NAME: gifteeInformation?.name,
		GIFTEE_WISHLIST: gifteeInformation?.wishlist?.join(", "),
	});

	return configuredPrompt;
}
