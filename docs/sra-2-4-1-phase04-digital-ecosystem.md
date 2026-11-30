# SRA PORTFOLIO 2.4.1 — PHASE 04: DIGITAL ECOSYSTEM

**Mission:** SRA PORTFOLIO 2.4.1 — Spatial Experience Completion & Integration — Finalize the Arcade Universe.

**Phase:** 04 — Digital Ecosystem

**Baseline:** Phase 01 source audit (`docs/sra-2-4-1-phase01-source-audit.md`), Phase 02 Global Scene Integration, Phase 03 Builder / Creator Swipe.

---

## Delivered

### 1. Zone → SRA Core module ecosystem chain

The website is now treated as one cohesive digital world: the scene director names the
narrative, and the SRA core monument answers with the module that owns the zone.

- `src/scripts/animations/journey/scene-director.ts` gained the authored
  `CORE_MODULE_BY_SCENE` map (design §7 scene connections):

  | Scene | Core module |
  |---|---|
  | `about` | `identity` |
  | `experience` | `career` |
  | `skills` | `abilities` |
  | `certificates` | `archive` |
  | `contact` | `signal` |

- On every scene change the director dispatches the existing `sra:core-module` custom
  event with `{ module }` (or resets the core to idle when the scene has no module, e.g. the
  title screen, project worlds, finale placeholder).

- `src/scripts/animations/scroll/hero.ts` (`initHeroCore`) owns the module state +
  camera push path and listens for `sra:core-module` on `document`. The director never
  touches hero internals directly — the event is the single hand-off.

- Hotspot clicks already flow through `setActive` → push, so scroll-driven zone entry and
  manual hotspot selection now share one source of truth (no duplicate state or tween
  systems).

### 2. Hand-off symmetry

- Leaving the `top` (title / SRA Core) scene → core reset to idle (Phase 02).
- Entering a mapped zone scene → core module lights + camera push (Phase 04).
- Leaving a mapped zone scene for another mapped zone → the new module replaces the old
  one through the same single-active logic.

---

## Constraints honoured

- No new scroll engine, no second camera system, no new content database.
- Calm motion / reduced motion keep the state mirror but skip the camera push
  (`pushCoreModule` already bypasses calm).
- No scroll lock, no global touch interception — zone entry stays scroll-driven and native.

---

## Verification status (phase 04)

- Source change: Biome clean, `npm run build` → `Complete!` (6 pages).
- Browser QA (agent-browser session) on `http://127.0.0.1:4321`:
  - boot → scene `top`, core idle, all hotspots idle;
  - scroll into `#experience` → scene `experience`, core `active`, hotspot `career=active`;
  - scroll into `#skills` → scene `skills`, core `active`, hotspot `abilities=active`;
  - return to title → core idle, all hotspots idle.
- `agent-browser errors` → clean (no console errors during ecosystem QA).

## Next phase

- Phase 05 — Player Record refinement.
