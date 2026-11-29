# SRA PORTFOLIO 2.4 — PHASE 03: SPATIAL WORLD IMPLEMENTATION

**Mission:** SRA PORTFOLIO 2.4 — SPATIAL ARCADE UNIVERSE
**Phase:** 03 — SPATIAL WORLD IMPLEMENTATION (spatial world implemented; core + world dressing + QA hardening)
**Design source:** `docs/sra-2-4-phase02-spatial-design.md`
**Baseline:** Phase 01 audit green, Phase 02 design locked.

---

## Delivered in this slice

### 1. SRA Core — central voxel monument

- Markup: `.hero-core` stage inserted into the hero section (`src/pages/index.astro`), between the scene atmosphere and the hero shell.
- Geometry: `.hero-core-frame` (pixel-cut frame, hard chromatic offset shadow, `content-box` sizing), three voxel tiers
  (`base` ink cube, `mid` blue cube, `apex` yellow gem) using `aspect-ratio` steps + inset top-face shading,
  plus `.hero-core-vein` (red → purple → yellow energy filament) animated by `core-vein-pulse`.
- Tag: `.hero-core-tag` — `UNIT-01 // CORE` (mono, uppercase).

### 2. SRA Core hotspots

Five module anchors into real journey zones (native anchor navigation):

| Hotspot | href | Module |
|---|---|---|
| `--identity` | `#about` | IDENTITY |
| `--career` | `#experience` | CAREER |
| `--abilities` | `#skills` | ABILITIES |
| `--archive` | `#certificates` | ARCHIVE |
| `--signal` | `#contact` | SIGNAL |

- State: single-active via `data-core-state` on hotspot + `.hero-core` (mirrors SRA 2.3 capture pattern).
- Label visibility: CSS-owned (`:hover`, `:focus-visible`, `[data-core-state="active"]`).
- Ping animation: `core-hotspot-ping` on the hotspot block.
- Module block upgraded to a flat voxel cube (top face via `::before`, side face via `::after`), active state scales the cube and swaps the hard shadow, explicit `:focus-visible` ring.

### 2b. World dressing (same slice)

- `.hero-core-sigil` — deterministic `PixelSigil seed="SRA-CORE"` mirrored emblem on the base cube.
- `.hero-core-satellite` — two floating voxel clusters (blue/yellow/red and purple/blue) around the core, reusing `float-step` with offset delays; hidden below `64rem`.
- `.hero-core-base` — four-colour stepped pedestal under the frame, grounding the monument.
- `.hero-core-annotation` — two vertical mono annotations (`X 042 / Y 118`, `ZONE // TITLE`) at the frame flanks, hidden below `64rem`. Together with `UNIT-01 // CORE` this stays at the design cap of three technical strings.
- `.hero-core-tag` positioning fixed: the label was previously offset from the full stage height (rendered below the hero); it now sits under the pedestal relative to the core centre.
- Hover/focus on a hotspot nudges the apex gem (CSS only, no transform conflict with the camera or entrance timelines).

### 3. Camera integration

- `.hero-core-rig` (world dressing) and `.hero-core-nav` (module anchors) are parallax owners in the scrubbed hero timeline
  (`src/scripts/animations/scroll/hero.ts`), with `coreY` / `coreScale` authored per breakpoint
  (desktop: `coreY: -4, coreScale: 1.035`; mobile: `coreY: -2, coreScale: 1.02).
- No second ScrollTrigger — same timeline, same source of truth.

### 4. Entrance

- `.hero-core-frame` added to the READY entrance timeline in `src/scripts/animations/scroll/sections.ts`
  (fade + rise, `steps(5)`), marked motion for calm-mode reset.
- The entrance stays on the frame only; the rig / nav keep camera ownership so the two systems never write the same transform.

### 5. Motion safety

- `core-vein` / `core-satellite` / `core-hotspot-ping` animations disabled under `html[data-motion="calm"]` and
  `@media (prefers-reduced-motion: reduce) html:not([data-motion="full"])`.
- Light theme overrides added for frame (incl. active variant), tag, hotspot block.

### 6. Interaction hardening (slice QA findings)

- Keyboard: Enter now relies on native anchor activation (click → activation + navigation);
  Space is translated into a synthetic click for modules that do not activate natively.
- Layering: hotspots now live in `.hero-core-nav` (`z-index: 3`, pointer-events none, hotspots auto) layered
  above `.hero-shell` (`z-index: 2`) and below the fixed HUD. The camera no longer transforms `.hero-core`
  itself, so the nav layer keeps module anchors clickable where the shell box overlaps them.
- Voxel tiers corrected: markup carries `hero-core-tier--*` modifier classes alongside `data-core-tier` —
  CSS previously targeted modifier classes only, so tier geometry was silently inactive.
- Light theme: active frame chromatic edge override added after the light-theme frame rule (specificity ordering).

---

## Verification status (this slice)

- `npm run verify` → green after slice (Biome clean, `astro check` 0/0/0, build 6 pages `Complete!`).
- Browser QA (phase 03 slice, agent-browser sessions `sra24-phase03`, `sra24final`) → delivered findings:
  - Hero core stage present in built output (`.hero-core` full-bleed, `.hero-core-frame` 195×385 @ desktop metrics).
  - Voxel tiers render with real geometry after selector fix; base `190×190` → mid `118×118` → apex `72×72`.
  - Deterministic sigil (`PixelSigil seed="SRA-CORE"`) sits centred on the base cube.
  - Hotspots resolve as real anchors (`#about`, `#experience`, `#skills`, `#certificates`, `#contact`).
  - Single-active state verified live: click → `data-core-state=active` on hotspot + core, siblings reset to `idle`.
  - Active tag computed opacity = `1`; frame border + shadow resolve to chromatic red.
  - Real (CDP mouse) click lands on the hotspot layer — prior stack order blocked hit-testing.
  - Keyboard: Enter → activation + native navigation; Space → synthetic click. `:focus-visible` confirmed true.
  - Hover → tag opacity `1`, apex micro-nudge (`translateY(-4)`).
  - Calm / reduced-motion / light-theme / mobile viewports: all consistent, no console errors during QA.
- Remaining for final report: `npm run verify` final gate, full route sweep, calm + reduced-motion on final build.

