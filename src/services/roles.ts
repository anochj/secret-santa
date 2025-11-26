import { getParticipantByPhone } from "./participants";
import { participantsTable } from "../db/schema";
import { eq } from "drizzle-orm";
import { db } from "../db/d1";

export async function getSanta(phone: string) {
    const santa = await db
        .select()
        .from(participantsTable)
        .where(eq(participantsTable.gifteePhone, phone))
        .get();

    return santa;
}

export async function getGiftee(
    phone: string,
    participant?: typeof participantsTable.$inferSelect | null,
) {
    const santa = participant ?? await getParticipantByPhone(phone);
    if (!santa || !santa.gifteePhone) return null;
    return await getParticipantByPhone(santa.gifteePhone);
}

export async function setGiftee(santaPhone: string, gifteePhone: string) {
    return db
        .update(participantsTable)
        .set({ gifteePhone })
        .where(eq(participantsTable.phone, santaPhone))
        .returning()
        .execute();
}