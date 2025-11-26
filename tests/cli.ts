#!/usr/bin/env bun
import * as fs from "node:fs";
import * as path from "node:path";
import { seedParticipant } from "../scripts/seed";

const CONFIG_FILE = path.join(import.meta.dir, ".test-numbers.json");
const DEFAULT_URL = "http://localhost:3000/twilio-webhook";

interface PhoneInfo {
	name: string;
	phone: string;
}

interface PhoneConfig {
	currentPhone: string;
	phones: Record<string, PhoneInfo>;
}

// Load or create config
function loadConfig(): PhoneConfig {
	if (fs.existsSync(CONFIG_FILE)) {
		return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
	}
	return {
		currentPhone: "",
		phones: {},
	};
}

function saveConfig(config: PhoneConfig): void {
	fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

// Send message to webhook
async function sendMessage(phone: string, message: string): Promise<string> {
	const formData = new URLSearchParams();
	formData.append("From", phone);
	formData.append("Body", message);

	try {
		const response = await fetch(DEFAULT_URL, {
			method: "POST",
			headers: {
				"Content-Type": "application/x-www-form-urlencoded",
			},
			body: formData.toString(),
		});

		if (!response.ok) {
			throw new Error(`HTTP ${response.status}: ${response.statusText}`);
		}

		return await response.text();
	} catch (error) {
		if (error instanceof Error) {
			return `Error: ${error.message}`;
		}
		return "Unknown error occurred";
	}
}

// Simple readline utility
function question(prompt: string): Promise<string> {
	return new Promise((resolve) => {
		process.stdout.write(prompt);
		process.stdin.resume();
		process.stdin.once("data", (data) => {
			resolve(data.toString().trim());
		});
	});
}

function formatPrompt(config: PhoneConfig): string {
	if (!config.currentPhone) {
		return "[no-phone]> ";
	}
	const current = config.phones[config.currentPhone];
	if (!current) {
		return "[no-phone]> ";
	}
	return `[${current.name} ${current.phone}]> `;
}

function printHelp() {
	console.log("");
	console.log("Commands:");
	console.log("  /add           add a new phone and seed participant");
	console.log("  /switch        switch current phone");
	console.log("  /list          list saved phones");
	console.log("  /help          show this help");
	console.log("  /exit          quit");
	console.log("");
	console.log("Anything else is sent as a message from the current phone.");
	console.log("");
}

async function handleAdd(config: PhoneConfig) {
	const name = await question("Name: ");
	const phone = await question("Phone (e.g. +1234567890): ");

	if (!name || !phone) {
		console.log("Invalid input, cancelled.");
		return;
	}

	console.log("Adding participant and saving phone...");

	try {
		await seedParticipant(name.trim(), phone.trim());

		config.phones[phone.trim()] = {
			name: name.trim(),
			phone: phone.trim(),
		};

		if (!config.currentPhone) {
			config.currentPhone = phone.trim();
		}

		saveConfig(config);
		console.log("Done.");
	} catch (error) {
		console.log(
			`Error adding to database: ${
				error instanceof Error ? error.message : "Unknown error"
			}`,
		);
		console.log("You may need wrangler running or the database available.");
	}
}

async function handleSwitch(config: PhoneConfig) {
	const phoneList = Object.keys(config.phones);
	if (phoneList.length === 0) {
		console.log("No phones saved. Use /add first.");
		return;
	}

	console.log("");
	console.log("Saved phones:");
	phoneList.forEach((phone, index) => {
		const info = config.phones[phone];
		if (!info) return;
		const current = phone === config.currentPhone ? " <- current" : "";
		console.log(`  [${index + 1}] ${info.name} ${info.phone}${current}`);
	});

	const selection = await question(
		`Select a number (1-${phoneList.length}) or enter to cancel: `,
	);
	if (!selection) return;

	const index = Number.parseInt(selection, 10) - 1;
	if (Number.isNaN(index) || index < 0 || index >= phoneList.length) {
		console.log("Invalid selection.");
		return;
	}

	const selected = phoneList[index];
	config.currentPhone = selected;
	saveConfig(config);

	const info = config.phones[selected];
	if (info) {
		console.log(`Switched to ${info.name} ${info.phone}.`);
	}
}

function handleList(config: PhoneConfig) {
	const phoneList = Object.keys(config.phones);
	if (phoneList.length === 0) {
		console.log("No phones saved yet.");
		return;
	}

	console.log("");
	console.log("Saved phones:");
	phoneList.forEach((phone) => {
		const info = config.phones[phone];
		if (!info) return;
		const current = phone === config.currentPhone ? " <- current" : "";
		console.log(`  • ${info.name} ${info.phone}${current}`);
	});
}

async function main() {
	const config = loadConfig();

	console.log("Twilio Webhook Test CLI");
	printHelp();

	while (true) {
		const input = await question(formatPrompt(config));

		const trimmed = input.trim();
		if (!trimmed) {
			continue;
		}

		if (trimmed === "/exit" || trimmed === "/quit" || trimmed === "/q") {
			console.log("Goodbye.");
			process.exit(0);
		}

		if (trimmed === "/help") {
			printHelp();
			continue;
		}

		if (trimmed === "/add") {
			await handleAdd(config);
			continue;
		}

		if (trimmed === "/switch") {
			await handleSwitch(config);
			continue;
		}

		if (trimmed === "/list") {
			handleList(config);
			continue;
		}

		// Default: treat input as message
		if (!config.currentPhone) {
			console.log("No current phone selected. Use /add or /switch first.");
			continue;
		}

		console.log("Sending...");
		const response = await sendMessage(config.currentPhone, trimmed);
		console.log("");
		console.log("Response:");
		console.log(response);
		console.log("");
	}
}

if (import.meta.main) {
	main().catch((error) => {
		console.error(error);
		process.exit(1);
	});
}
