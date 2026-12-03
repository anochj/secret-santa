import type { Queryable } from "../../db/client";
import type { Voice } from "../../integrations";
import { pronunciationRules } from "./pronunciation";
import { listPronunciations } from "./pronunciation.queries";

/**
 * Keeps Santa's voice dictionary in step with people's names and aliases
 * (decision 0027). Call the returned function after any change to a person;
 * it doesn't need awaiting. Syncs run one at a time and each reads the
 * database when it starts, so the last one always sends the latest rules.
 * It remembers what it last sent, so changes that leave the rules alone make
 * no calls; a failed sync is logged and the next change retries it.
 */
export function createPronunciationSync(db: Queryable, voice: Voice) {
  let sent: string | null = null;
  let queue = Promise.resolve();
  return function syncPronunciations(): Promise<void> {
    queue = queue
      .then(async () => {
        const rules = pronunciationRules(listPronunciations(db));
        const key = JSON.stringify(rules);
        if (key === sent) return;
        await voice.setPronunciations(rules);
        sent = key;
      })
      .catch((error) => {
        console.error("Pronunciation sync failed:", error);
      });
    return queue;
  };
}
