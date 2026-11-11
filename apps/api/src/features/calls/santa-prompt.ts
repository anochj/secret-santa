import template from "../../agents/prompts/santa-voice.md" with {
  type: "text",
};
import type { CallVariables } from "./call-context";

/**
 * Pure: the Santa agent's system prompt with this call's variables filled in.
 * Sent as a prompt override on every call, so the reviewed file is what runs.
 * We fill the placeholders ourselves because ElevenLabs doesn't document
 * substituting them inside an overridden prompt. One pass, so a value that
 * contains `{{…}}` is left as it is.
 */
export function renderSantaPrompt(variables: CallVariables): string {
  return withoutReviewerNote(template).replace(
    /\{\{(\w+)\}\}/g,
    (placeholder, name: string) =>
      Object.hasOwn(variables, name)
        ? variables[name as keyof CallVariables]
        : placeholder,
  );
}

/** The leading HTML comment is for reviewers, not for Santa. */
function withoutReviewerNote(text: string): string {
  return text.replace(/^\s*<!--[\s\S]*?-->\s*/, "");
}
