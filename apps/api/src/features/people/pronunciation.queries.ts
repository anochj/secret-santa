import { isNotNull } from "drizzle-orm";
import type { Queryable } from "../../db/client";
import { people } from "../../db/schema";

/** Everyone with a pronunciation alias, for Santa's voice dictionary. */
export function listPronunciations(db: Queryable) {
  return db
    .select({
      id: people.id,
      name: people.name,
      pronunciation: people.pronunciation,
    })
    .from(people)
    .where(isNotNull(people.pronunciation))
    .all();
}
