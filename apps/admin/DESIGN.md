---
name: Secret Santa Dashboard
description: The quiet back office behind a Santa who calls you, in snow white, winter navy and one pine-green action.
colors:
  ground: "#f3f5f8"
  page: "#ffffff"
  soft: "#f4f6f9"
  ink: "#16233a"
  ink-2: "#4a5a70"
  ink-3: "#66758a"
  line: "#e2e8ef"
  line-strong: "#cfd8e3"
  pine: "#1d7a4f"
  pine-hover: "#17663f"
  pine-ink: "#ffffff"
  pine-text: "#15613d"
  frost: "#2a62b8"
  cran: "#c0343c"
  brand: "#c0343c"
  amber: "#8f5b06"
  cover: "#1b5e3f"
  cover-mark: "#ffffff"
  scrim: "rgba(10, 18, 32, 0.45)"
typography:
  display:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1
  label:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.5
  badge:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 700
    lineHeight: 1.5
  caption:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12.5px"
    fontWeight: 600
    lineHeight: 1.5
  code:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "24px"
    fontWeight: 400
    letterSpacing: "0.35em"
    fontFeature: "tnum"
rounded:
  xs: "6px"
  mark: "8px"
  sm: "10px"
  md: "12px"
  lg: "14px"
  pill: "999px"
spacing:
  "1": "4px"
  "1.5": "6px"
  "2": "8px"
  "2.5": "10px"
  "3": "12px"
  "3.5": "14px"
  "4": "16px"
  "5": "20px"
  "7": "28px"
  "9": "36px"
components:
  button-primary:
    backgroundColor: "{colors.pine}"
    textColor: "{colors.pine-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "38px"
  button-primary-hover:
    backgroundColor: "{colors.pine-hover}"
  button-secondary:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "38px"
  button-secondary-hover:
    backgroundColor: "{colors.soft}"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.cran}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "38px"
  button-wide:
    height: "44px"
    width: "100%"
  button-text:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.xs}"
    padding: "4px 6px"
  button-text-hover:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink}"
  button-text-danger:
    textColor: "{colors.cran}"
  input:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "40px"
  input-code:
    typography: "{typography.code}"
    height: "52px"
  field-label:
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
  badge:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink-2}"
    typography: "{typography.badge}"
    rounded: "{rounded.pill}"
    padding: "3px 10px"
  badge-paired:
    backgroundColor: "color-mix(in srgb, #2a62b8 13%, transparent)"
    textColor: "{colors.frost}"
  badge-active:
    backgroundColor: "color-mix(in srgb, #1d7a4f 12%, transparent)"
    textColor: "{colors.pine-text}"
  nav-link:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
  nav-link-active:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink}"
  brand-mark:
    backgroundColor: "{colors.brand}"
    textColor: "#ffffff"
    rounded: "{rounded.mark}"
    size: "28px"
  cover-band:
    backgroundColor: "{colors.cover}"
    height: "104px"
  next-step-panel:
    backgroundColor: "color-mix(in srgb, #1d7a4f 8%, #ffffff)"
    rounded: "{rounded.md}"
    padding: "18px 20px"
  inset:
    backgroundColor: "{colors.soft}"
    rounded: "{rounded.md}"
    padding: "18px"
  notice:
    backgroundColor: "color-mix(in srgb, #8f5b06 12%, transparent)"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "12px 14px"
  table-header:
    textColor: "{colors.ink-3}"
    typography: "{typography.caption}"
    padding: "8px 12px"
  table-cell:
    typography: "{typography.body-sm}"
    padding: "12px"
  radio-option:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "12px 14px"
  radio-option-checked:
    backgroundColor: "color-mix(in srgb, #1d7a4f 7%, #ffffff)"
  dialog:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "22px"
    width: "min(440px, calc(100vw - 32px))"
  toast:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "12px 14px"
---

# Design System: Secret Santa Dashboard

## Overview

**Creative North Star: "The Snowy Back Office"**

The dashboard is the calm room behind a Santa who phones people. Snow-white working surfaces sit on a faint cool ground, text is a deep winter navy, and one pine green marks the single thing to do next. The polish bar is Notion and Things: soft 10-12px corners, hairline borders instead of shadows, generous spacing, one friendly and highly legible sans. It's festive the way a well-kept house in December is festive. The warmth is in small details, never on the controls.

Exactly one surface is decorative: a Notion-style pine cover band with a few faint snowflakes, on the Event and My Secret Santa pages only. Everything else is plain, flat and app-like, because the family audience includes older relatives on phones in store aisles. The system turns down both the stock slate shadcn look and any visual metaphor. There are no Santa characters, sleighs or wrapping-paper textures.

Density is relaxed. Sections are headed groups separated by a hairline rule, not a stack of identical cards. Tables collapse into stacked label/value rows on phones, and status is always a word, never a color alone.

**Key Characteristics:**
- Snow white (#ffffff) working surfaces, winter navy (#16233a) ink, hairline (#e2e8ef) separators.
- Pine green is the only action color; frost blue for links, focus and info; cranberry only for destructive actions, failures and the gift mark.
- One typeface, Atkinson Hyperlegible Next, from the 30px page title down to 12.5px table headers.
- Flat at rest; only floating layers (dialog, toast) cast a shadow.
- One festive surface, the pine cover band, on two pages only.
- Lucide line icons at 16px, stroke 2, round caps.

## Colors

A quiet winter palette, mostly white and navy, with one pine accent doing the work and blue and red kept for meaning.

### Primary
- **Pine Green** (`pine`): Fill of the primary button, the radio-checked dot and border, the welcomed check, toast icon and text caret. One primary button per screen, holding the next step (Run pairing, Start, Text me a code, Sign in).
- **Deep Pine** (`pine-hover`): Hover fill of the primary button.
- **Snow on Pine** (`pine-ink`): Label on pine fills. White in light mode; near-black (#04170d) in dark mode, where pine lightens.
- **Pine Text** (`pine-text`): Pine for small text on a pine tint, such as the "Started" badge. It's darker than Pine Green so it holds contrast on the tint (7.5:1 on white).

### Secondary
- **Frost Blue** (`frost`): Links, the 2px focus outline, the input focus border and its 3px halo, and the "Paired" badge. It's information, never action.

### Tertiary
- **Cranberry** (`cran`): Destructive actions (Archive, Remove), the "Couldn't reach them" state and the "Needs attention" line. Outline and text only, never a solid fill.
- **Cranberry Gift** (`brand`): Fill of the small gift logo mark. It matches Cranberry in light mode and stays deeper in dark mode (#b8434a), so the logo doesn't glow.
- **Lantern Amber** (`amber`): Waiting and warning: the "Not yet (2 tries)" state and the tinted notice (failed webhooks). Always with an icon.

### Neutral
- **Cool Snow Ground** (`ground`): The canvas behind the sign-in card. Signed-in screens sit on Snow White.
- **Snow White** (`page`): Every working surface: top bar, page body, inputs, secondary buttons, dialog, toast.
- **Pale Ice** (`soft`): Hover fills, the active nav pill, the neutral badge and the inset behind add-forms (Add someone, wishlist).
- **Winter Navy** (`ink`): Primary text and headings (15.7:1 on white).
- **Slate Dusk** (`ink-2`): Secondary text: hints, field labels, nav links, text buttons, dialog body (7.0:1).
- **Fog Slate** (`ink-3`): Tertiary text: table headers, counts beside headings, placeholders, unset values ("Not decided yet", "—"), the "Not yet" state, fact labels, select chevrons (4.7:1 on white).
- **Hairline Frost** (`line`): All 1px separators: top bar, section-head rules, table rows, list rows, dialog and toast edges.
- **Field Edge** (`line-strong`): The stronger 1px edge on inputs, secondary buttons and radio cards. Hover moves it to Fog Slate.
- **Cover Pine** (`cover`) and **Snowflake White** (`cover-mark`): The cover band and its snowflake strokes, drawn at 22% opacity.
- **Night Scrim** (`scrim`): The modal backdrop.

### Dark mode

Dark mode redefines the same tokens and changes no structure. The ground is #0b1320 and the page #111b2b, with soft #17243a, ink #e7edf5, ink-2 #aab7c9, ink-3 #8b9ab0, line #233349 and line-strong #31445f. Pine lightens to #46b97f (hover #5ccb92) with near-black labels (#04170d), and pine-text becomes #6fd59f. Frost goes to #7eaef0, cran #f07f84, brand #b8434a and amber #e3b25a. The cover darkens to #164a33 with marks #d9f0e3, and the scrim is rgba(0, 0, 0, 0.6). Dark mode follows `prefers-color-scheme` unless `data-theme="light"` overrides it, and `data-theme="dark"` forces it.

### shadcn/ui mapping

When the app moves to shadcn/ui on Tailwind v4, set its variables from these tokens and keep the project names as extra variables:

| shadcn variable | Token |
|---|---|
| `--background` / `--card` / `--popover` | `page` |
| `--foreground` / `--card-foreground` / `--popover-foreground` | `ink` |
| `--primary` / `--primary-foreground` | `pine` / `pine-ink` |
| `--secondary` / `--secondary-foreground` | `soft` / `ink` |
| `--muted` / `--muted-foreground` | `soft` / `ink-2` |
| `--accent` / `--accent-foreground` | `soft` / `ink` |
| `--destructive` | `cran` |
| `--border` | `line` |
| `--input` | `line-strong` |
| `--ring` | `frost` |

Keep `ground`, `ink-3` (as `--subtle`, for placeholders and table headers), `pine-hover`, `pine-text`, `frost`, `amber`, `brand`, `cover`, `cover-mark` and `scrim` as custom variables. The full light and dark map is in `.impeccable/design.json` under `extensions.shadcnVariables`.

### Named Rules
**The One Green Action Rule.** A screen has at most one pine-filled button, and it's the next step. Re-run pairing, Save and Add are white secondary buttons, even when they're the only button in their section.

**The Cranberry Means Careful Rule.** Cranberry only appears on something that removes, stops or failed, plus the gift mark. It's never a fill on a working control and never decoration.

**The Never Color Alone Rule.** Every status carries a word, and participant states also carry a Lucide icon (check, clock, alert). Badges add a 7px dot in their own color. Red and green must never be the only way to tell two states apart.

## Typography

**Display Font:** Atkinson Hyperlegible Next (with system-ui, -apple-system, Segoe UI, sans-serif)
**Body Font:** Atkinson Hyperlegible Next
**Label/Mono Font:** none distinct. Numbers use tabular figures from the same face.

**Character:** One face, built for legibility, with open letterforms that read well for older relatives on small phones. Hierarchy comes from weight (400, 600, 700) and size, not from a second family.

### Hierarchy
- **Display** (700, 30px, 1.15, -0.01em): Page titles: the event name, "Events", "Hi Maya". Drops to 25px under a 720px container. The sign-in title is 26px.
- **Headline** (700, 18px, 1.3): Section heads (Details, Participants, Pairing and Start, dialog titles). A count can follow in Fog Slate at 15px/600 with tabular figures.
- **Title** (700, 15px): Sub-heads inside an inset ("Add someone") and emphasized names in rows (700 weight at body size).
- **Body** (400, 15px, 1.5): Default text, input values, radio options, facts.
- **Body small** (400, 14px): Hints under section heads in Slate Dusk, capped at 68ch; table cells; notices.
- **Button** (700, 14px): All buttons. Wide sign-in buttons are 15px.
- **Label** (600, 13px): Field labels above inputs, in Slate Dusk; the radio legend.
- **Badge** (700, 13px): Status pills.
- **Caption** (600, 12.5px): Table column headers, in Fog Slate, sentence case, not uppercase.
- **Code** (400, 24px, 0.35em tracking, tabular, centered): The 6-digit sign-in code field only.

### Named Rules
**The One Face Rule.** Atkinson Hyperlegible Next does everything. Don't add a display serif, a mono or a festive script.

**The Tabular Numbers Rule.** Phone numbers, counts, wishlist sizes and timestamps use `font-variant-numeric: tabular-nums` so columns line up.

## Layout

The content column is centered: 980px max on organizer screens and 720px on My Secret Santa. Padding is 28px at the sides and top and 40px at the bottom. Sections are spaced 36px apart, and items inside a section sit 14px apart. A section head is a headline plus an optional hint, separated from its content by a 1px hairline with 10px padding under it.

The top bar is a slim white strip (12px by 28px padding) with the brand on the left and nav links on the right (Events, My Secret Santa, Sign out). The cover band, where used, sits directly under it at full frame width. Then come the back link, the title row (title plus badge, wrapping) and the content.

Forms use a 3-column grid (gaps 14px rows, 16px columns), with full-width fields spanning all columns; the wishlist form uses 1.3fr / 1fr. Single-line add-forms (new event, exclusions, organizers) are a wrapping flex row of inputs flexing from 180px, followed by the button. Section action buttons sit left-aligned under their fields.

Responsive behavior runs off the app's container width:
- **At or under 720px:** side gutters drop to 16px (padding 20/16/32), section gap to 30px. The brand word and the "Sign out" label hide (the icon stays), the cover shrinks to 72px, form grids go to 2 columns, next-step actions fill the row with Archive on its own line, and tables become stacked rows (name and row actions on top, then label/value pairs with 96px labels).
- **At or under 460px:** all form grids go to 1 column and the facts list stacks label over value.

Sign-in is a 380px column centered on Cool Snow Ground: brand mark and title, then the form, 22px apart.

## Elevation & Depth

The system is flat. Resting surfaces have no shadows. Depth comes from hairline borders, Pale Ice fills (insets, hover, the active nav) and one pine-tinted panel. Only layers that float above the page cast a soft, diffuse navy shadow.

### Shadow Vocabulary
- **Dialog** (`box-shadow: 0 24px 60px -12px rgba(10, 18, 32, 0.35)`): The confirm dialog (Start the event?), over the Night Scrim.
- **Toast** (`box-shadow: 0 12px 30px -10px rgba(10, 18, 32, 0.3)`): Bottom-right confirmations ("Saved.", "Paired everyone.").
- **Focus halo** (`box-shadow: 0 0 0 3px` frost at 22%): Inputs and selects on focus, with the border turning Frost Blue. Other focusable elements get a 2px Frost Blue outline at 2px offset.

### Named Rules
**The Hairline Not Shadow Rule.** Panels, tables, buttons and inputs are separated by 1px lines and tonal fills, never shadows. A shadow means the layer floats and will go away.

## Shapes

Corners are soft and consistent: 10px for controls (buttons, inputs, selects, radio cards, nav pills, notices), 12px for panels (next-step panel, insets, toasts), and 14px for the dialog. Small text buttons use 6px, and the gift mark is a 28px square at 8px (40px at 11px on sign-in). Badges are full pills. All borders are 1px solid, except 1.5px on radio circles and wishlist tick circles. Radios are custom circles: checked fills with a 5px pine ring. The only decorative shape is the Lucide snowflake on the cover band.

## Components

The feel is soft and tidy: white controls with quiet edges, one green button that's obviously the move, and nothing that shouts.

### Buttons
- **Shape:** gently rounded (10px), 38px tall, 14px side padding, 8px gap between icon and label, 16px Lucide icon leading.
- **Primary:** Pine Green fill and border, Snow on Pine label. Hover goes to Deep Pine. One per screen.
- **Secondary (default):** Snow White fill, Field Edge border, Winter Navy label. Hover fills Pale Ice.
- **Danger:** transparent fill, cranberry label, border mixed 35% cranberry into Hairline Frost. Hover adds an 8% cranberry wash. Irreversible actions confirm in a dialog first.
- **Wide:** full width, 44px, 15px label, for sign-in.
- **Text button:** no border, Slate Dusk, 4px by 6px padding, 6px radius, Pale Ice on hover. The danger variant is cranberry with the 8% wash. Used for row actions (Edit, Remove) and "Use a different number".
- **States:** color, background and border transition over 150ms; pressed nudges down 1px; disabled is 50% opacity.

### Chips (status badges)
- **Style:** pill, 3px by 10px, 13px/700, with a 7px dot in the text color.
- **Variants:** Draft and Archived are neutral (Pale Ice, Slate Dusk). Paired is frost on a 13% frost tint. Started is Pine Text on a 12% pine tint.

### Cards / Containers
- **Next-step panel:** the one pine-tinted block per page (8% pine into white, border 22% pine into Hairline Frost, 12px radius, 18px by 20px padding). Copy on the left (headline plus Slate Dusk explanation); actions on the right, with Archive set 20px apart.
- **Inset:** Pale Ice, 12px radius, 18px padding, no border. Holds add-forms under a list.
- **Notice:** amber at a 12% tint, 10px radius, amber alert icon, Winter Navy text.
- **Sections:** not cards. A headed group with a hairline under the head.

### Inputs / Fields
- **Style:** 40px tall, Snow White, 1px Field Edge, 10px radius, 12px side padding, 15px text, Fog Slate placeholders. The label sits 6px above in 13px/600 Slate Dusk. Textareas auto-height with 10px by 12px padding.
- **Hover:** border goes to Fog Slate.
- **Focus:** border turns Frost Blue with a 3px frost halo at 22%. No outline.
- **Select:** a native select with appearance reset and a 16px Lucide chevron in Fog Slate, 12px from the right.
- **Code field:** 52px, 24px tabular digits, 0.35em tracking, centered.

### Navigation
- **Top bar:** white, hairline bottom border. The brand is the cranberry gift mark plus "Secret Santa" at 16px/700.
- **Links:** 14px/600 Slate Dusk, 6px by 10px padding, 10px radius. Hover and current page get a Pale Ice pill with Winter Navy text. On the event page, the Events link stays current.
- **Back link:** 14px/600 Slate Dusk with a leading arrow icon, above the page title.
- **Mobile:** the brand word and "Sign out" label hide; links tighten to 13.5px.

### Tables
- **Style:** full-width, no outer border, 1px hairline under each row (none on the last), 12px cell padding, 14px text. Headers are 12.5px/600 Fog Slate, left-aligned and sentence case.
- **Row:** name in 700, optional sub-line in 13px Fog Slate (pronunciation). A "Needs attention" line in 13px/600 cranberry with an alert icon. Row actions are right-aligned text buttons. Hover washes the row with 70% Pale Ice over 120ms.
- **Participant states:** Yes (pine, check icon, 700), Not yet (N tries) (amber, clock icon), Couldn't reach them (cranberry, alert icon, 700), Not yet (Fog Slate, no icon).
- **Phone:** stacked rows under 720px (see Layout).

### Lists
- **Style:** rows with 10px by 4px padding and hairlines between. A row is the item text, which grows, plus a trailing text button or value. Wishlist items for your recipient lead with a 22px circle (1.5px Field Edge) holding a pine gift icon.

### Contact radio cards
- **Style:** one bordered row per option (1px Field Edge, 10px radius, 12px by 14px padding, 15px text) with an 18px custom circle.
- **Checked:** the circle becomes a 5px pine ring; the card's border turns pine on a 7% pine wash. Hover moves the border to Fog Slate.

### Cover band (signature)
A full-width band in Cover Pine, 104px tall (72px on phones), with three to five Lucide snowflakes (12-22px, stroke 1.6, Snowflake White at 22% opacity) scattered toward the right. It's `aria-hidden`, holds no content and appears only on the Event and My Secret Santa pages.

### Dialog and toast
- **Dialog:** Snow White, hairline border, 14px radius, 22px padding, max 440px, dialog shadow over the scrim. Headline title, Slate Dusk body, buttons right-aligned 20px below (Cancel secondary, confirm primary).
- **Toast:** bottom-right stack, Snow White, hairline border, 12px radius, 14px/600 text with a pine check icon. Enters over 200ms by sliding up 8px from 40% opacity on `cubic-bezier(.16,1,.3,1)`, and leaves after about 3s.

### Facts list
A two-column property list (max-content labels, 20px gap) for event details on My Secret Santa. Labels are 14px Fog Slate with a leading Lucide icon (calendar, gift, pin, dollar, star). Values are 15px Winter Navy, or Fog Slate when unset. It stacks under 460px.

### Recipient name
On My Secret Santa, once the event has started, the recipient's name is set at 28px/700 under "Who you're buying for", followed by their wishlist. Before the event starts, a hint takes its place.

## Do's and Don'ts

### Do:
- **Do** give each screen at most one Pine Green primary button, for the next step; everything else is a white secondary or a text button.
- **Do** separate content with 1px Hairline Frost lines and Pale Ice fills, and head each section with a headline plus a hairline rule.
- **Do** pair every status with a word, and participant states with a Lucide check, clock or alert icon.
- **Do** set destructive actions apart: cranberry outline or text, 20px away from the main actions, and confirmed in a dialog when irreversible.
- **Do** use tabular figures for phone numbers, counts and timestamps.
- **Do** collapse tables into stacked label/value rows at or under a 720px container, and form grids to one column at or under 460px.
- **Do** keep Fog Slate text on Snow White; on Cool Snow Ground it falls to 4.3:1.
- **Do** use Lucide line icons at 16px, stroke 2, round caps and joins, in `currentColor`.

### Don't:
- **Don't** use cranberry for anything other than destructive actions, failure or attention states and the gift mark.
- **Don't** put shadows on resting surfaces; only the dialog and toasts float.
- **Don't** put festive decoration on controls, tables or forms; the cover band on Event and My Secret Santa is the only festive surface.
- **Don't** tint more than one block per page with pine; the next-step panel owns it.
- **Don't** ship shadcn's default slate or zinc theme; remap its variables to these tokens.
- **Don't** add a visual metaphor or illustration (Santa characters, sleighs, ornaments, wrapping-paper textures).
- **Don't** add a second typeface.
