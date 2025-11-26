import { logger } from "hono/logger";
import { Hono } from "hono";
import { getAgent } from "./services/ai";
import { Runner } from "@openai/agents";
import { getParticipantByPhone } from "./services/participants";
import { addToConversation } from "./usecases/conversation";
import { verifyTwilioRequest } from "./middleware/twilio";

const app = new Hono();
app.use(logger());

app.get("/", (c) => {
	return c.text("ok", 200);
});

app.post("/twilio-webhook", verifyTwilioRequest, async (c) => {
	const params = c.get("twilioParams" as never) as
		| Record<string, string>
		| undefined;

	const userPhone = params?.From;
	const userMessage = params?.Body;

	if (!userPhone || !userMessage) {
		return c.text("Invalid request", 400);
	}

	const participant = await getParticipantByPhone(userPhone);
	if (!participant) {
		return c.text(
			"Hi! We couldn't find your number in the event participants. Please contact the event admin to be added.",
		);
	}

	try {
		const conversation = await addToConversation(userPhone, {
			role: "user",
			content: userMessage,
		});

		const agent = await getAgent(participant);
		const runner = new Runner(agent);
		const { finalOutput } = await runner.run(agent, conversation);

		await addToConversation(userPhone, {
			role: "assistant",
			content: finalOutput as string,
		});

		return c.text(finalOutput as string);
	} catch (e) {
		console.error("Error processing Twilio message:", e);
		return c.text(
			"Something went wrong processing your message. Please contact an admin.",
		);
	}
});

export default app;
