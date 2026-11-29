# SRA PORTFOLIO 2.4 — PHASE 02: SPATIAL ART DIRECTION

**Mission:** SRA PORTFOLIO 2.4 — SPATIAL ARCADE UNIVERSE
**Phase:** 02 — SPATIAL ART DIRECTION
**Baseline:** Phase 01 audit passed (`npm run verify` EXIT 0, build OK, working tree clean at `b8cd87e`).
**Field Captures 2.3 reference:** `docs/sra-2-3-final-report.md`

---

## 1. DESIGN BRIEF TRANSLATION

The upgrade brief asks for one coherent digital world instead of unrelated sections.

| Igloo inspiration | → | SRA translation | Existing SRA asset reused |
|---|---|---|---|
| Full-screen 3D environment | → | Full-viewport world stage (chromatic skyline + core) | `.hero-world`, hero camera wrappers |
| Central sculptural object | → | Central **SRA CORE** voxel monument | PixelArt / PixelSprite / SVG block system |
| Scroll-driven camera | → | Scrubbed GSAP ScrollTrigger camera | `initHeroCinematic` (`hero.ts`) |
| Interactive hotspots | → | Floating voxel modules with technical labels | `[data-*]` hooks pattern, gallery interaction |
| Small technical annotations | → | Mono micro-labels (`SRA-… // …`) | `--font-mono`, `--font-pixel` tokens |
| Particle transformation (footer) | → | Pixel particle observatory (Phase 08) | Canvas/OGL decision deferred |
| Progressive asset loading | → | Stage-scoped asset loading | `fetchpriority` + lazy pixel sprites |

| Lusion inspiration | → | SRA translation | Existing SRA asset reused |
|---|---|---|---|
| Editorial typography | → | Arcade pixel type + Space Grotesk body (existing) | tokens |
| Swipe-to-change | → | Horizontal world modules (existing gallery pattern) | `initGalleries` |
| Stats / awards / expertise | → | Player Record counts + Ability Circuit (existing) | collections-driven numbers |
| Sound control | → | AudioDeck stays single source | unchanged |

**Intentional non-translations:** no 3D engine, no scroll hijack, no scroll lock, no fake metrics/awards/client logos.

---

## 2. VISUAL SYSTEM (established, must be preserved)

- **Palette:** six-colour chromatic chaos — red `#ff303f`, yellow `#ffd83d`, blue `#2864ff`, purple `#873bff`, black `#0a0a0d`, white. Dark/light themes designed independently, not inverted.
- **Materials:** flat chromatic materials with hard 8-bit offset shadows (`--shadow-1..3`, `--shadow-hot`, `--shadow-cobalt`, `--shadow-violet`). Glow via `color-mix` chromatic translucency, never raw blur-heavy neon.
- **Geometry:** 4px pixel unit (`--px-unit`), pixel-cut clip paths (`--pixel-cut-sm/-lg`), hard offset shadows.
- **Typography:** Space Grotesk (editorial/body), Silkscreen (arcade labels), IBM Plex Mono (technical data). Oversized type used selectively.

## 3. SRA CORE — CENTRAL ARTIFACT (design decision)

**Concept:** the visitor's monument is not a generic tower. It is a stacked modular voxel core whose composition mirrors the player's identity: build (stacked cubes), data (circuit lattice), create (open expressive lattice).

**Proposed geometry (Phase 03 implementation):**
- Base platform: stepped square of ink cubes (2×2 modules, red edge accent).
- Body: column of stacked chromatic/ink cubes, stepped profile (1 module per tier, 5–7 tiers), height ~ `clamp(9rem, 34vmin, 15rem)`.
- Core gem: single brightest cube (yellow core, red/purple energy veins) at apex.
- Front face: mirrored pixel sigil or pixel-notch emblem — reuse `PixelSigil` (seeded by player name) to stay original, not copied from existing skill sigils? Note: `PixelSigil` generates from a skill seed; for the core we can pass a fixed seed (`"SRA-CORE"`) to keep it deterministic and distinct.
- Floating energy ring: thin chromatic outline rotating slowly (CSS steps animation, respects reduced motion).

**Interaction beats:**
- Idle: static voxel core, ambient flicker on energy veins.
- Hover/focus (fine pointer): chromatic edge border (red family per tone) + small mono label `SRA-CORE // UNIT-01` + camera micro-perspective nudge.
- Selected (hotspot): core becomes primary focus — energy veins intensify, label settles, camera push toward core.

**Reject:** 3D model, photoreal core, generic hexagon tower, excessive glow.

## 4. VOXEL ENVIRONMENT (design decision)

- **Depth layers:** far (skyline/terrain back), mid (floating voxel modules), near (slab debris / grid).
- **Floating modules:** authored from existing pixel building blocks (`PixelArt`, `PixelSprite`, `WorldGlyph`, hand SVG). Meaning assigned only to real portfolio dimensions (projects, career records, abilities, archive) — no invented entities.
- **Terrain:** perspective floor strip (existing `.hero-floor` pattern) extended with voxel block rows.
- **Grid:** optional faint 8-bit grid plane for depth, hidden on mobile.

## 5. HOTSPOT + ANNOTATION LAYER (design decision)

- Hotspot modules live inside the world stage, one per scene transition the player can jump to:
  - `SRA-CORE // MODULE — IDENTITY` (About)
  - `SRA-CORE // MODULE — CAREER` (Experience)
  - `SRA-CORE // MODULE — ABILITIES` (Skills)
  - `SRA-CORE // MODULE — ARCHIVE` (Certificates / Field Captures)
  - `SRA-CORE // MODULE — SIGNAL` (Contact / Finale)
- Each hotspot: floating pixel block + mono label + object ID; revealed on hover/focus/tap; click → smooth-scroll to existing section (native behavior, no hijack).
- Annotations around core: max ~3 small mono strings at any time (coordinate, zone, unit), avoid clutter.

## 6. CAMERA PERSPECTIVE (design decision)

- Keep existing wrapper contract: `.hero-world` (depth), `.hero-shell` (camera), `.hero-copy`, `.hero-visual`, `.ticker`.
- Phase 03 change: add `.hero-core` (or core wrapper) as a scroll parallax target inside the existing scrubbed timeline with its own fromTo — no second ScrollTrigger.
- Scroll down → camera moves closer to core / modules separate; scroll up → reverse. Scrubbed timeline guarantees reversibility.
- Touch devices keep authored title-screen presentation (existing behavior preserved).

## 7. SCENE CONNECTIONS (zone → environment)

| Zone | Environment | Core module link |
|---|---|---|
| Hero (title) | SRA Core stage | core idle |
| About | Identity archive | module IDENTITY |
| Experience | Pixel Career World | module CAREER |
| Skills | Ability Circuit | module ABILITIES |
| Projects | Voxel Project Worlds | module PROJECTS |
| Certificates | Credential Vault | module ARCHIVE |
| Field Captures | Visual Memory Exhibition | module MEMORIES |
| Contact | Signal Portal | module SIGNAL |
| Finale | Pixel Particle Observatory | module FINALE |

## 8. RENDERING ARCHITECTURE

- **Keep:** Micro Slats as sole WebGL background; no new full-screen WebGL.
- **Prefer:** CSS 2.5D + perspective + SVG crispEdges pixel geometry + existing GSAP transforms.
- **No new dependency** (no OGL scene additions, no Three.js) unless a Phase 03 spike justifies it; quality bar first.

## 9. CONSTRAINTS FOR PHASE 03

- No scroll lock / no global touch preventDefault; horizontal world scroll only inside explicit zones.
- Calm motion → static core, no animations, annotations readable.
- `prefers-reduced-motion` → reduced states.
- Mobile: tap-to-select hotspots, static/low-cost geometry, readable annotations, native scroll.
- Keyboard: focus-visible ring, Enter/Space activation, aria labels.

## 10. PHASE 03 IMPLEMENTATION SCOPE (ordered)

1. Add SRA CORE markup into hero stage (`src/pages/index.astro`) using existing pixel building blocks.
2. Add core CSS (`src/styles/hero.css` or new `src/styles/spatial.css` — decision pending) with voxel geometry + chromatic edge + label.
3. Extend hero camera timeline (`src/scripts/animations/scroll/hero.ts`) with core parallax + focus states.
4. Add hotspot modules + annotation layer markup + interactions (`src/scripts/interactions.ts` or new spatial controller).
5. Scene connection: hotspot click → native anchor scroll (existing patterns).
6. QA: viewports, motion, theme, keyboard, touch, reduced motion, `npm run verify`.

---

**Phase 02 verdict:** design system locked. No implementation decisions beyond this document were finalized yet; Phase 03 builds strictly against it.
