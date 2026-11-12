import type { contactPreferences, urgencies } from "../../db/schema";

/**
 * Pure: whether Santa calls or texts about a topic of this priority
 * (decision 0026). `sms` people get texts; `important_only` people get a call
 * only for high priority; everyone else, including people who haven't said,
 * gets calls for medium and high. After an exhausted welcome, texts only.
 */
export function routeChannel(input: {
  preference: (typeof contactPreferences)[number] | null;
  priority: (typeof urgencies)[number];
  textsOnly: boolean;
}): "call" | "sms" {
  const { preference, priority } = input;
  if (input.textsOnly || preference === "sms") return "sms";
  if (preference === "important_only")
    return priority === "high" ? "call" : "sms";
  return priority === "low" ? "sms" : "call";
}
