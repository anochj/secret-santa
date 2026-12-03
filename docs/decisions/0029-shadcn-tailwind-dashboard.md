# 0029. Dashboard styled with shadcn/ui on Tailwind v4

- Date: 2026-12-03
- Status: Accepted

## Context
The dashboard used one hand-written stylesheet. Anoch wanted a festive, friendly look that stays easy to use, built on stock components ("something like shadcn") rather than custom ones. The look went through three rounds the same day; Anoch picked "Storybook": a black-and-white SaaS dashboard with Christmas characters and clichés throughout. It's recorded in `apps/admin/DESIGN.md` and `apps/admin/PRODUCT.md`.

## Decision
- `apps/admin` uses Tailwind CSS v4 through `@tailwindcss/vite`, and shadcn/ui components (Radix base) copied into `src/components/ui/`. `components.json` holds the shadcn settings; `@/` resolves to `src/`.
- `src/index.css` maps shadcn's CSS variables to the DESIGN.md tokens, plus a few extra ones (`--hero`, `--subtle`, chip tints). The look is light only.
- Fonts are Inter, with Mountains of Christmas for display moments, self-hosted through `@fontsource`, so no third-party font host is involved.
- Confirmations use an in-page dialog instead of `window.confirm`, and results show as toasts (Sonner) instead of a line of text at the top of the page.

## Alternatives considered
- Keep the hand-written CSS and restyle it. Possible, but every component (dialog, toast, selects, radios) would be custom.
- A component library with its own runtime styling (MUI, Chakra). Heavier, and harder to make look like anything but itself.

## Consequences
- Adding a component is `bunx --bun shadcn@latest add <name>` from `apps/admin`; the generated files are ours to edit.
- Amends [0008](0008-vite-react-admin.md): Vite now also runs the Tailwind plugin.
