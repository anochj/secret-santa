import inbound from "../../agents/prompts/santa-voice/inbound.md" with {
  type: "text",
};
import notPaired from "../../agents/prompts/santa-voice/not-paired.md" with {
  type: "text",
};
import outbound from "../../agents/prompts/santa-voice/outbound.md" with {
  type: "text",
};
import recipient from "../../agents/prompts/santa-voice/recipient.md" with {
  type: "text",
};
import relays from "../../agents/prompts/santa-voice/relays.md" with {
  type: "text",
};
import screening from "../../agents/prompts/santa-voice/screening.md" with {
  type: "text",
};
import unknownCaller from "../../agents/prompts/santa-voice/unknown-caller.md" with {
  type: "text",
};
import welcome from "../../agents/prompts/santa-voice/welcome.md" with {
  type: "text",
};
import template from "../../agents/prompts/santa-voice.md" with {
  type: "text",
};
import type { CallVariables } from "./call-context";

/**
 * Pure: the Santa agent's system prompt for this call. Code picks the
 * sections from the call's state (decision 0024), so Santa never has to work
 * out whether to welcome, reveal or answer a screener. Then the variables are
 * filled in one pass, so a value that contains `{{…}}` is left as it is.
 */
export function renderSantaPrompt(variables: CallVariables): string {
  if (variables.known !== "yes") return fill(unknownCaller.trim(), variables);

  const outboundCall = variables.call_direction === "outbound";
  const sections: Record<string, string> = {
    call_section: outboundCall ? outbound : inbound,
    pairing_section:
      variables.needs_welcome === "yes"
        ? welcome
        : variables.pairing_status === "revealed"
          ? recipient
          : notPaired,
    relay_section: variables.relay_news === "none" ? "" : relays,
    screening_section: outboundCall ? screening : "",
  };
  const assembled = withoutReviewerNote(template)
    .replace(/\{\{(\w+_section)\}\}/g, (placeholder, name: string) =>
      Object.hasOwn(sections, name)
        ? (sections[name] as string).trim()
        : placeholder,
    )
    // An empty section leaves a gap.
    .replace(/\n{3,}/g, "\n\n");
  return fill(assembled, variables);
}

/** Every section file, for tests that check their placeholders. */
export const santaPromptParts = {
  template,
  inbound,
  outbound,
  welcome,
  recipient,
  notPaired,
  relays,
  screening,
  unknownCaller,
};

function fill(text: string, variables: CallVariables): string {
  return text.replace(/\{\{(\w+)\}\}/g, (placeholder, name: string) =>
    Object.hasOwn(variables, name)
      ? variables[name as keyof CallVariables]
      : placeholder,
  );
}

/** The leading HTML comment is for reviewers, not for Santa. */
function withoutReviewerNote(text: string): string {
  return text.replace(/^\s*<!--[\s\S]*?-->\s*/, "");
}
