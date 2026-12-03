---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/pages/EventPage.tsx","src/pages/EventsPage.tsx","src/pages/MyPage.tsx","src/pages/LoginPage.tsx"]
---

# Dashboard (all roles)

Scope: the whole web dashboard, Operate mode. Organizers and participants weighted equally; laptop and phone. Deliverable this round: a mockup page of the real screens for review, no app code.

## Direction contract

THESIS: The same dashboard, same screens, sections and copy, restyled to Notion/Things polish with a quiet Christmas palette. It refuses both the stock slate shadcn look and any visual metaphor.

OWN-WORLD: Snow-white surfaces on a faint cool ground, deep winter-navy text. Pine green is the only action color; frost blue for links, focus and info; cranberry red only for destructive actions and the small gift logo. One friendly, highly legible sans, soft 10-12px radii, hairline borders instead of shadows, Lucide icons, generous Things-like spacing. The one festive surface is a Notion-style cover band in pine with a few sparse snowflake marks, on the Event and My Secret Santa pages only; everything else stays plain.

STORY: An organizer sees the event's status and the one next step, then details, people, exclusions and organizers. A participant sees the event details, then who they're buying for, their wishlist and how Santa reaches them, in the real app's order.

FIRST VIEWPORT: Event page: slim white top bar (logo, Events / My Secret Santa, Sign out); a short pine cover band; back link; event name with a status badge; a green-tinted "Pairing and Start" panel holding the next action as the primary button, Archive set apart; then headed sections, not identical cards.

FORM: canon (standing exit), played straight. seed:4703b85105250326

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
