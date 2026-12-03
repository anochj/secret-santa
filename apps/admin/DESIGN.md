# Secret Santa dashboard: Storybook

A black-and-white SaaS dashboard where all the colour comes from a cast of Christmas characters and the classic clichés. Chosen 2026-12-03 (see PRODUCT.md, Brand Commitments). The code is the source of truth: tokens in `src/index.css`, characters in `src/components/character.tsx`, building blocks in `src/components/layout.tsx`.

## Rules

1. **Black and white chrome.** Surfaces are white, text is near-black `#111111`, borders are a light grey hairline. Buttons, nav and cards never take a brand colour.
2. **Colour lives in the characters.** Santa, an elf, a reindeer, a snowman, gingerbread and a penguin, each a flat drawing on its own tinted circle. Every person gets one (`characterFor(id)`), always next to their name, never instead of it. Characters are decorative (`aria-hidden`).
3. **One night-sky hero per page.** The event and participant pages open with a black rounded card (`Hero`): sparse snow dots, a moon, and, on wide screens, the cast lined up on a snowbank. Its buttons are white (`hero`) and outlined (`hero-outline`).
4. **Clichés in titles, plain words where it counts.** Section titles and empty states use the clichés ("The Nice List", "Naughty pairs", "Shake the hat", "Send the sleigh", "Head elves", "Letters from Santa", "My stocking", "Empty stocking", "sleeps until…"). Hints, errors and confirm dialogs say plainly what happens.
5. **State is a word plus a tint.** Chips pair a label with a tinted background: done (green), next (black), waiting (amber), failed (red), wish (pink-red), empty (dashed). Never colour alone.
6. **Display face for moments only.** Mountains of Christmas for event names in heroes, the countdown and the sign-in title. Everything else is Inter.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--background` / `--card` | `#ffffff` | Page and cards |
| `--foreground` / `--primary` | `#111111` | Text, primary buttons, "up next" outlines |
| `--muted` | `#f6f6f6` | Inset forms, footer tip |
| `--muted-foreground` | `#525252` | Hints and body copy in cards |
| `--subtle` | `#6b6b6b` | Small labels, counts |
| `--border` / `--input` | `#ededed` / `#d9d9d9` | Card hairlines / field borders |
| `--hero` | `#0b0b0b` | Night-sky hero |
| `--destructive` | `#b91c1c` | Remove, Archive confirm, errors |
| `--ring` | `#2563eb` | Focus |
| Chip tints | success `#166534`/`#eaf7ee`, warning `#92400e`/`#fef3c7`, wish `#991b1b`/`#fef2f2` | State chips |

Type: Inter 400–700 (14px body, 22px section titles, 30px page titles); Mountains of Christmas 700 (44–64px). Radius: 16px cards, 24px heroes, 10px fields, pill buttons and chips.

## Components

- **Hero**: black card, snow and moon, optional `art` (the `CastLineup`), hidden art on phones.
- **Section**: 22px bold title, optional count and hint, optional action.
- **Card**: 16px radius hairline card; `strong` adds the black 1.5px outline for the step that's up next.
- **Chip**: the state label described above.
- **Inset**: grey rounded block for add and edit forms.
- **Buttons**: pill; `default` black, `outline` black border, `hero` / `hero-outline`, `text` / `text-destructive` for row actions.

## Don't

- Don't colour the chrome (green buttons, red headers, tinted pages).
- Don't use a character in place of a name or a status word.
- Don't put clichés in dialogs or errors where they'd blur what happens.
- Don't add snowfall animation, sounds or emoji.
