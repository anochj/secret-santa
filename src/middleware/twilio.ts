import type { Context, Next } from "hono";
import twilio from "twilio";

export const verifyTwilioRequest = async (c: Context, next: Next) => {
	// Skip validation in development
	if (c.env.NODE_ENV !== "production") {
		// Still need to parse and store formData for downstream handlers
		const formData = await c.req.formData();
		const params: Record<string, string> = {};
		for (const [key, value] of formData.entries()) {
			params[key] = value.toString();
		}
		c.set("twilioParams", params);
		return next();
	}

	const authToken = c.env.TWILIO_AUTH_TOKEN;

	if (!authToken) {
		return c.text("Server configuration error", 500);
	}

	const twilioSignature = c.req.header("X-Twilio-Signature");

	if (!twilioSignature) {
		return c.text("Unauthorized", 401);
	}

	const url = new URL(c.req.url);
	const fullUrl = url.toString();

	const formData = await c.req.formData();
	const params: Record<string, string> = {};

	for (const [key, value] of formData.entries()) {
		params[key] = value.toString();
	}

	const isValid = twilio.validateRequest(
		authToken,
		twilioSignature,
		fullUrl,
		params,
	);

	if (!isValid) {
		return c.text("Unauthorized", 401);
	}

	// Store parsed params for downstream handlers
	c.set("twilioParams", params);
	await next();
};
