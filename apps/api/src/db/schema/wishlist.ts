import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, id } from "./columns";
import { participants } from "./events";

export const wishlistItems = sqliteTable(
  "wishlist_items",
  {
    id: id(),
    participantId: integer()
      .notNull()
      .references(() => participants.id),
    /** Always set; generated from the link when only a URL was given. */
    description: text().notNull(),
    url: text(),
    createdAt: createdAt(),
    /** Soft delete. Live items have deleted_at IS NULL. */
    deletedAt: text(),
  },
  (t) => [index("wishlist_items_participant").on(t.participantId)],
);
