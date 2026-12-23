# v2 screen rebuild — shared brief

Every screen task in `2026-12-17-v2-redesign.md` (Tasks 6–11) follows this brief. Read it fully before touching a screen.

## Where things are

- Repo: `allocat-web/` (Next.js 16 App Router, React 19, Tailwind v4). Branch `redesign/v2`. Read `CLAUDE.md` for the data architecture (IDB → React Query → sync queue). **Do not change data hooks, server actions, the sync engine or the DB schema.** Presentation and UI state only, unless the task says otherwise.
- Design source of truth: `../allocat-design/` — static HTML mockups (`<page>.html`), page CSS (`<page>.css`), behaviour JS (`<page>.js`, `*-data.js` are mock data only). Kit rules: `../allocat-design/KIT.md` (read it). Specs: `../allocat-design/docs/superpowers/specs/`.
- The kit CSS is already ported and global:
  - `app/kit/tokens.css` (colours, glass, type, radii, motion; dark = `[data-theme="dark"]`, set together with `.dark` by next-themes),
  - `app/kit/ui.css` (all shared components: `.card`, `.list > li > .row`, `.btn--*`, `.chip--*`, `.segmented`, `.meter`, `.field`, `.sheet`, `.empty`, `.callout`, …; `iconify-icon` selectors were renamed to `.ic`),
  - `app/kit/shell.css` (page frame for the real document, sheets as fixed overlays, tab bar, sidebar),
  - `app/kit/paw-watermark.css`.
- React layer: `components/kit/index.tsx` — `Page`, `PageHead`, `NavBar`, `NavAction`, `Section`, `SectionHead`, `Caption`, `List`, `Row`, `IconBtn`, `Switch`, `Segmented`, `ChipFilters`, `Meter`, `StatTiles`, `Empty`, `Callout`, `Sheet` (vaul). Use these or the raw kit class names — same markup.
- Icons: `components/ui/Icon.tsx` → `<Icon name="solar:wallet-bold" />`. Names must be **string literals** (a script collects them). After adding any new name run `node scripts/icons/build-solar-subset.mjs` (it fails on a name that does not exist in Solar; pick another). Linear in nav/buttons, bold in row tiles.
- Logo: `components/brand/Brand.tsx` (`BrandMark`, `BrandWordmark`, `BrandLockup`, colour = currentColor). Never use any other logo image.
- Legacy primitives in `components/ui/` (Button, Card, Chip, ConfirmDrawer, drawer) are already shimmed onto kit classes; prefer kit markup in rebuilt screens.

## How to rebuild a screen

1. Read the design HTML for the screen, its page CSS and its JS (for behaviour/states), then the current web component(s).
2. Port the page CSS to `app/kit/screens/<screen>.css`, wrapped in `@layer components { … }`, and add `@import "./kit/screens/<screen>.css";` in `app/globals.css` after the other kit imports. Drop rules that only exist for the mock (`.phone`, `.screen`, `.status-bar`), rename `iconify-icon` → `.ic`. Keep class names identical to the design so the CSS ports 1:1.
3. Rewrite the component's JSX to the design markup, wired to the existing hooks/props/mutations. Keep every existing feature that the design does not explicitly remove (tour ids like `id="dashboard-…"` used by `lib/tour/tourSteps.ts`, analytics calls, haptics, festive hooks) — restyle them instead.
4. Remove `lucide-react` and `MaterialSymbol` usage from every file you touch (use `Icon`).
5. Pages: root tab screens use `<Page tabbed>`; sub-pages use `<Page>` + `<NavBar>`. Sheets use kit `Sheet` (or `.sheet` classes on vaul `Drawer.Content` + `.sheet-backdrop` on `Drawer.Overlay`, plus `repositionInputs={false}`).
6. Empty, loading and error states must exist and use kit pieces (`Empty`, skeleton blocks with `.card`/`fill-subtle`).

## Rules

- Money: the app is multi-currency. Never hard-code `₹` or `en-IN`; use the existing helpers (`components/ui/CurrencyText`, `CurrencySymbol`, `lib/number-format.ts`, `useCurrency`). The design shows ₹ only as sample data.
- Numbers: never `tabular-nums`. Big amounts (₹12,45,800+, ₹1,00,00,000) must not overflow their box: `min-width: 0` on flex children and a downscaling or wrapping rule on hero figures.
- Colours only from tokens (`var(--text)`, `--muted`, `--brand`, `--positive`, `--danger`, `--warning`, `--fill-*`, `--glass-*`…). No hard-coded greys. Both light and dark must work.
- One primary button per view; destructive = red.
- Titles use Bricolage via kit title classes; body text is the system font (already global).
- Tailwind utilities are fine for one-off layout, but prefer the kit classes for anything the kit covers.
- Accessibility: buttons have labels, icon-only buttons have `aria-label`, sheets have titles.

## Checks before you finish

- `node scripts/icons/build-solar-subset.mjs`
- `npx tsc --noEmit` (no errors)
- `npx eslint <files you changed>` (no new errors)
- `npx vitest run <tests near what you changed>` and add tests for any new pure helper.
- Do **not** start a dev server or run `next build` (one dev server already runs on :3000; the machine has 8 GB RAM).
- Commit only the files you changed (`git add <paths>`; never `git add -A`, never `.claude/`), one short subject line, e.g. `feat(home): v2 home`. End the commit message with a blank line and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Report: files changed, anything from the design you could not map to real data (and what you did instead), anything left undone.
