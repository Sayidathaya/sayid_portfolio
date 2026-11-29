# SRA PORTFOLIO 2.4 — PHASE 04: SCROLL STORYTELLING

**Mission:** SRA PORTFOLIO 2.4 — SPATIAL ARCADE UNIVERSE
**Phase:** 04 — SCROLL STORYTELLING (slice 1 + slice 2 delivered)
**Design source:** `docs/sra-2-4-phase02-spatial-design.md` (section 7 scene connections)
**Baseline:** Phase 03 spatial world delivered and QA-hardened.

---

## Delivered in this slice

### 1. Scene entry crossfade

- The living pixel environment gains a fade-in on scene activation:
  - `.scene-atmo-wash` animates `scene-atmo-fade` (dark: `0 → 0.8`, light: `0 → 0.56`).
  - Animation runs with `steps(3, end)` and `both` fill, so calm/reduced contexts keep the authored value.
- Implementation is CSS-only on the existing `[data-scene-fx][data-active]` selector owned by the scene director;
  no new scroll layer, no second engine.

### 2. Hotspot-triggered core camera push (Phase 04 remainder)

- `pushCoreModule()` in `src/scripts/animations/scroll/hero.ts` pushes the central core:
  - targets `.hero-core-rig` + `.hero-core-nav` (single writer while idle, so the manual push does not
    fight the scrubbed hero camera);
  - values per breakpoint: desktop `yPercent -6 / scale 1.12`, mobile `yPercent -4 / scale 1.06;
  - duration `1.1s`, ease `power3.inOut`; killed and restarted on each new module selection;
  - bypassed under calm motion.
- Triggered from the single-active hotspot controller (`initHeroCore`).

### 3. Motion safety

- Calm mode: `html[data-motion="calm"] .scene-atmo-wash { animation: none; }`.
- Reduced motion: `animation: none !important` for `.scene-atmo-wash` inside the existing
  `@media (prefers-reduced-motion: reduce)` block of `journey.css`.

---

## Verification status (this slice)

- `npm run verify` → final green run pending after the camera-push implementation.
- Browser QA (phase 04, agent-browser session `sra24final`) → core push verified live:
  select module → rig/nav transform moves (`scale 1.06 / translateY -66.97` on mobile viewport),
  state + navigation to zone anchor (`#about`) confirmed, console clean.


## Next slices

- Phase 05+ … final release hardening and final A–J report lock for 2.4.

