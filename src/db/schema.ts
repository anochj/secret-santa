import { sql } from "drizzle-orm";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export type ConversationPart = {
	role: "user" | "assistant";
	content: string;
};

export const participantsTable = sqliteTable("participants", {
	phone: text("phone").notNull().primaryKey(),
	name: text("name").notNull(),
	wishlist: text("wishlist", { mode: "json" }).$type<string[]>().default([]),
	conversation: text("conversation", { mode: "json" })
		.$type<ConversationPart[]>()
		.default([]),
	gifteePhone: text("giftee_phone"),
	gifteeName: text("giftee_name"),
	isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
});

export const eventsTable = sqliteTable("events", {
	id: text("id")
		.$defaultFn(() => Bun.randomUUIDv7())
		.default(sql`(lower(hex(randomblob(16))))`)
		.primaryKey(),
	title: text("title").notNull(),
	venue: text("venue").notNull(),
	date: text("date"),
	theme: text("theme").notNull(),
	budget: integer("budget").notNull(),
	information: text("information").default(""),

	pairing_complete: integer("pairing_complete", { mode: "boolean" })
		.notNull()
		.default(false),
	welcome_messages_sent: integer("welcome_messages_sent", { mode: "boolean" })
		.notNull()
		.default(false),
});
