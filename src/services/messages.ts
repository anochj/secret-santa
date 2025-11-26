import twilio from "twilio";
import { env } from "cloudflare:workers";

const twilioClient = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);

export async function sendTwilioMessage(to: string, body: string) {
	if (env.NODE_ENV !== "production") {
		console.log(`Twilio message to ${to}: ${body}`);
		return;
	}

	return twilioClient.messages.create({
		body,
		from: env.TWILIO_PHONE_NUMBER,
		to,
	});
}
