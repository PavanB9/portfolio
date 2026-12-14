# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Pavan Bandla's personal CS portfolio: a single static HTML page (`index.html`), zero build step, zero external runtime dependencies (system fonts, inline SVG icons, no npm/pip packages). Deployed as-is to GitHub Pages. This is a deliberate choice, not a limitation — there's no app state or routing that would justify a framework here.

## Commands

```bash
python serve.py            # serve at http://localhost:8000, opens the browser
python serve.py 5050       # custom port
```

`serve.py` is a zero-dependency stdlib HTTP server (no install step). There is no build, lint, or test command — this is plain HTML/CSS/JS served directly.

## Architecture

Everything lives in three files, split by concern, no components/modules:

- **`index.html`**: all page content, one file, sections marked with HTML comments (`<!-- ===== HERO ===== -->` etc.). Sections: hero, about, experience, projects, skills, certs, contact. A hidden SVG `<symbol>` sprite at the top of `<body>` holds the shared GitHub and outbound-arrow icons (`<use href="#i-gh">`). The `.route` strip (scroll-progress car + checkpoints) lives at the bottom of `<body>`, outside `<main>`; its checkpoints are `aria-hidden` with `tabindex="-1"` because the nav carries the same links.
- **`css/styles.css`**: a CSS-custom-property design system with an engineered, spec-sheet look (graphite, off-white, silver, one steel-blue `--accent`). Tokens (`--bg`, `--surface*`, `--text`, `--muted`, `--faint`, `--line*`, `--accent`, `--shadow-*`, `--car-*`) are defined once in `:root` and overridden under `[data-theme="light"]`, so a palette change is a token edit. `.panel` is the one elevated surface (solid, hairline border, soft downward shadow), used only for the hero spec sheet and project figures; everything else is laid out with hairline rules, mono uppercase labels, and numbered `.rule` section headers. Only `.nav` uses `backdrop-filter`.
- **`js/main.js`**: a single IIFE with independent blocks: theme toggle (localStorage), nav hairline on scroll, mobile menu (Escape closes), nav scroll-spy, and the route. The route is the site's one signature motion: car x = `scrollY / (scrollHeight - innerHeight)` times the track width. Checkpoint positions are each section's real anchor-jump offset, measured only on resize/load/`ResizeObserver`. The scroll handler only stores a target; a rAF loop eases toward it and stops itself when settled. Under `prefers-reduced-motion` the car jumps straight to the target.

## Working in this repo

- **No dashes in visible copy.** Use commas, colons, or plain hyphens instead of em/en dashes anywhere a user would read it (hero text, project descriptions, README prose). This applies to this repo's `README.md` and `index.html`, and to Pavan's other repo READMEs and his GitHub profile README (`PavanB9/PavanB9`, a separate repo, edited via the GitHub REST API rather than a local clone).
- **The car route is the only signature motion; keep the rest quiet.** The design was deliberately stripped of blobs, cursor effects, card tilt, glass, typing, scroll reveals, and hover lifts. Don't reintroduce decorative animation, and don't add `backdrop-filter`, animated `blur()`, or SVG `feTurbulence` without checking performance (a heavier earlier effects stack crashed the preview browser).
- **Projects in `index.html`** have a specific, user-maintained order; don't reorder them without being asked. The first four are `.feature` rows (alternating via `.feature--flip`, so re-alternate when one is added) with a `.fig` schematic whose steps come only from the project's own description; the rest are numbered `.entry` items in the `.index` grid. Projects with no live demo omit the `card__badge` live-demo pill; ones with a private/unlinked source repo use `.card__badge--muted` instead of a GitHub source link. Awards (e.g. Trialo's HackRU win) use a static `.card__badge--award` inside a `.badges` row next to the live-demo pill. Trialo is a team project: its source link points at the team repo `MaybeSam05/Trialo` (Pavan's `PavanB9/Trialo` is a fork).
- **GitHub badges** (in this repo's README and other project READMEs): Shields.io silently drops unrecognized `logo=` values instead of erroring, so a badge can "render" with no icon and look fine at a glance. Verify a logo slug actually exists before trusting it (compare rendered image byte size against a known-good badge and a nonsense-slug baseline, or check `https://cdn.simpleicons.org/<slug>` for a 200). Some expected logos don't exist in Simple Icons at all (e.g. `csharp`, `visualstudiocode`, `openai` — likely pulled for trademark reasons); for those, Shields.io accepts a fully custom icon via `logo=data:image/svg+xml;base64,<url-encoded-base64-svg>`.
