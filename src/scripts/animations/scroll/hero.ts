import { gsap, ScrollTrigger } from "../core/gsap";
import { isCalmMotion, onMotionChange } from "../core/motion";
import { getHudOffset } from "../core/smoother";
import { q, qa } from "../core/utils";
import { clearMotionStyles, createSectionSequence, markMotion } from "./sequences";

type Disposer = () => void;

/**
 * Hero camera move, adapted from Spylt's scroll-controlled opening.
 *
 * Transform ownership is deliberately split by wrapper:
 *   - `.hero-shell`  → camera rotation / scale
 *   - `.hero-core-rig` / `.hero-core-nav` → central SRA voxel monument depth / scale
 *   - `.hero-world`  → background depth
 *   - `.hero-copy`   → foreground copy depth
 *   - `.hero-visual` → monitor / record depth
 *
 * The READY entrance (sections.ts) animates the children of these wrappers,
 * never the wrappers themselves, so the two systems never write the same
 * transform. The previous implementation parallaxed `.hero-monitor` while the
 * entrance also wrote its `y`, which caused the visible hand-off glitch.
 *
 * `.hero-core` itself stays untransformed: it is the state host only. Keeping
 * it out of the stacking-context business lets `.hero-core-nav` sit above the
 * hero shell, so module hotspots stay clickable even where the shell box
 * overlaps them.
 */
export function initHeroCinematic(): Disposer | null {
  const hero = q<HTMLElement>(".hero");
  if (!hero) return null;

  let context: gsap.Context | null = null;
  let media: ReturnType<typeof gsap.matchMedia> | null = null;

  const world = q<HTMLElement>(".hero-world", hero);
  const shell = q<HTMLElement>(".hero-shell", hero);
  const coreRig = q<HTMLElement>(".hero-core-rig", hero);
  const coreNav = q<HTMLElement>(".hero-core-nav", hero);
  const copy = q<HTMLElement>(".hero-copy", hero);
  const visual = q<HTMLElement>(".hero-visual", hero);
  const ticker = q<HTMLElement>(".ticker", hero);
  const targets = [world, shell, copy, visual, ticker, coreRig, coreNav].filter(
    Boolean,
  ) as Element[];
  markMotion(targets);

  const clean = (): void => {
    media?.revert();
    media = null;
    context?.revert();
    context = null;
  };

  const build = (): void => {
    if (isCalmMotion()) return;
    const smartphone = (): boolean => window.matchMedia("(max-width: 47.99rem)").matches;
    if (ScrollTrigger.isTouch === 1 && !smartphone()) {
      /* Tablet touch keeps the authored title-screen presentation; smartphones
         use the lighter, static vertical handoff below in the same controller. */
      clearMotionStyles(
        [world, shell, copy, visual, ticker, coreRig, coreNav].filter(Boolean) as Element[],
      );
      return;
    }

    context = gsap.context(() => {
      const makeTimeline = (distance: {
        worldY: number;
        worldScale: number;
        shellRotate: number;
        shellScale: number;
        shellY?: number;
        animateCore?: boolean;
        coreY: number;
        coreScale: number;
        copyY: number;
        copyAlpha: number;
        visualY: number;
        visualScale: number;
        visualAlpha: number;
        tickerY: number;
        tickerAlpha: number;
      }): void => {
        const timeline = createSectionSequence({
          trigger: hero,
          start: () => `top ${Math.round(getHudOffset())}px`,
          end: "bottom top",
        });

        if (world) {
          timeline.fromTo(
            world,
            { yPercent: 0, scale: 1 },
            {
              yPercent: distance.worldY,
              scale: distance.worldScale,
              duration: 1,
              ease: "none",
            },
            0,
          );
        }

        const coreTargets: Array<Element | null> =
          distance.animateCore === false ? [] : [coreRig, coreNav];
        for (const target of coreTargets) {
          if (!target) continue;
          timeline.fromTo(
            target,
            { yPercent: 0, scale: 1 },
            {
              yPercent: distance.coreY,
              scale: distance.coreScale,
              duration: 1,
              ease: "none",
            },
            0,
          );
        }

        if (shell) {
          timeline.fromTo(
            shell,
            { rotate: 0, scale: 1, yPercent: 0 },
            {
              rotate: distance.shellRotate,
              scale: distance.shellScale,
              yPercent: distance.shellY ?? 3,
              duration: 1,
              ease: "none",
            },
            0,
          );
        }

        if (copy) {
          timeline.fromTo(
            copy,
            { yPercent: 0, autoAlpha: 1 },
            {
              yPercent: distance.copyY,
              autoAlpha: distance.copyAlpha,
              duration: 1,
              ease: "none",
            },
            0,
          );
        }

        if (visual) {
          timeline.fromTo(
            visual,
            { yPercent: 0, scale: 1, autoAlpha: 1 },
            {
              yPercent: distance.visualY,
              scale: distance.visualScale,
              autoAlpha: distance.visualAlpha,
              duration: 1,
              ease: "none",
            },
            0,
          );
        }

        if (ticker) {
          timeline.fromTo(
            ticker,
            { yPercent: 0, autoAlpha: 1 },
            {
              yPercent: distance.tickerY,
              autoAlpha: distance.tickerAlpha,
              duration: 1,
              ease: "none",
            },
            0,
          );
        }
      };

      media = gsap.matchMedia();

      media.add("(min-width: 64rem)", () => {
        makeTimeline({
          worldY: 6,
          worldScale: 1.04,
          shellRotate: 0.6,
          shellScale: 0.982,
          shellY: 3,
          coreY: -4,
          coreScale: 1.035,
          copyY: -16,
          copyAlpha: 0.22,
          visualY: -10,
          visualScale: 0.96,
          visualAlpha: 0.45,
          tickerY: -34,
          tickerAlpha: 0.4,
        });
      });

      media.add("(max-width: 47.99rem)", () => {
        makeTimeline({
          worldY: 2,
          worldScale: 1.005,
          shellRotate: 0,
          shellScale: 1,
          shellY: 0,
          animateCore: false,
          coreY: 0,
          coreScale: 1,
          copyY: -4,
          copyAlpha: 0.96,
          visualY: -4,
          visualScale: 0.99,
          visualAlpha: 0.98,
          tickerY: -12,
          tickerAlpha: 0.9,
        });
      });

      media.add("(min-width: 48rem) and (max-width: 63.99rem)", () => {
        makeTimeline({
          worldY: 4,
          worldScale: 1.02,
          shellRotate: 0.25,
          shellScale: 0.992,
          shellY: 3,
          coreY: -2,
          coreScale: 1.02,
          copyY: -8,
          copyAlpha: 0.5,
          visualY: -4,
          visualScale: 0.985,
          visualAlpha: 0.75,
          tickerY: -18,
          tickerAlpha: 0.6,
        });
      });
    }, document.body);
  };

  build();

  /* Calm mode must also stop the camera. Without this listener the hero kept
     fading and scaling under reduced motion when the toggle was used after
     boot, and never started when the page booted calm. */
  const stopMotion = onMotionChange((mode) => {
    clean();
    if (mode === "full") build();
  });

  return () => {
    stopMotion();
    clean();
  };
}

/**
 * SRA Core module hotspots (Phase 03 spatial world).
 *
 * Hotspots are real anchors into existing journey zones. Hover/focus label
 * visibility is CSS-owned; this controller keeps the single-active emphasis in
 * sync (`[data-core-state]` on the hotspot and on `.hero-core`) so the central
 * frame reacts to selection the same way the SRA 2.3 captures did.
 */
/**
 * Phase 04 — scroll storytelling, core module push.
 *
 * When a module hotspot becomes the selected world target, the central core
 * (voxel rig + module nav layer) gets a short camera push towards the camera
 * plane. The tween is manual on `.hero-core-rig` / `.hero-core-nav`; while the
 * player is idle the hero scrub writer is paused, so the manual push owns the
 * transform without fighting the ScrollTrigger camera.
 */
let corePushTimeline: gsap.core.Timeline | null = null;

export function pushCoreModule(duration = 1.1): void {
  const hero = document.querySelector<HTMLElement>(".hero");
  const rig = hero?.querySelector<HTMLElement>(".hero-core-rig");
  const nav = hero?.querySelector<HTMLElement>(".hero-core-nav");
  if (!rig || !nav) return;
  if (isCalmMotion()) return;
  if (window.matchMedia("(max-width: 47.99rem)").matches) return;

  const desktop = window.matchMedia("(min-width: 64rem)").matches;
  const coreY = desktop ? -6 : -4;
  const coreScale = desktop ? 1.12 : 1.06;

  corePushTimeline?.kill();
  const timeline = gsap.timeline({ duration, ease: "power3.inOut" });
  timeline.to(rig, { yPercent: coreY, scale: coreScale, duration, ease: "power3.inOut" });
  timeline.to(nav, { yPercent: coreY, scale: coreScale, duration, ease: "power3.inOut" });
  corePushTimeline = timeline;
  timeline.play();
}

export function initHeroCore(): Disposer | null {
  const hotspots = Array.from(
    document.querySelectorAll<HTMLAnchorElement>("[data-core-hotspot]"),
  );
  if (hotspots.length === 0) return null;

  const core = q<HTMLElement>(".hero-core");
  const readout = q<HTMLElement>("[data-core-readout]");
  const readoutLabel = q<HTMLElement>("[data-core-readout-label]");
  const readoutCopy = q<HTMLElement>("[data-core-readout-copy]");
  const consoleCopy = q<HTMLElement>("[data-core-console-copy]");
  const modeButtons = qa<HTMLButtonElement>("[data-core-mode]");
  const moduleTotal = String(hotspots.length).padStart(2, "0");
  const defaultDetail = `${moduleTotal} modules online · select a node`;
  const modeState = { inspect: false, explode: false };

  const viewCopy = (): string => {
    const smartphone = window.matchMedia("(max-width: 47.99rem)").matches;
    if (smartphone && (modeState.inspect || modeState.explode)) {
      const detail = modeState.inspect
        ? "Module summaries are expanded in place."
        : "Module cards are spaced for inspection.";
      return `Mobile diagram · ${detail} Tap a node to open its real section.`;
    }
    if (modeState.inspect && modeState.explode) {
      return "Exploded inspection · module layers separated. Hover, focus or tap a node to read its documented role.";
    }
    if (modeState.inspect) {
      return "Inspect mode · each node names the real section it opens. Hover, focus or tap for its documented role.";
    }
    if (modeState.explode) {
      return "Exploded view · core layers separated. Hover or focus a node for its documented role.";
    }
    return "Assembled view · hover or focus a module to read its documented role.";
  };

  const writeReadout = (label: string, detail: string, live: boolean): void => {
    if (readoutLabel) readoutLabel.textContent = label;
    if (readoutCopy) readoutCopy.textContent = detail;
    if (readout) readout.dataset.live = String(live);
  };

  const setActive = (hotspot: HTMLAnchorElement): void => {
    for (const other of hotspots) {
      if (other !== hotspot) other.setAttribute("data-core-state", "idle");
    }
    hotspot.setAttribute("data-core-state", "active");
    core?.setAttribute("data-core-state", "active");
    writeReadout(
      hotspot.dataset.coreLabel ?? "MODULE ONLINE",
      hotspot.dataset.coreDetail ?? defaultDetail,
      true,
    );
    if (consoleCopy) {
      consoleCopy.textContent =
        hotspot.dataset.coreExplain ?? hotspot.dataset.coreDetail ?? defaultDetail;
    }
    pushCoreModule();
  };

  const previewModule = (hotspot: HTMLAnchorElement): void => {
    writeReadout(
      hotspot.dataset.coreLabel ?? "MODULE ONLINE",
      hotspot.dataset.coreDetail ?? defaultDetail,
      false,
    );
    if (consoleCopy) {
      consoleCopy.textContent =
        hotspot.dataset.coreExplain ?? hotspot.dataset.coreDetail ?? defaultDetail;
    }
  };

  const resetCoreModules = (): void => {
    for (const hotspot of hotspots) hotspot.setAttribute("data-core-state", "idle");
    core?.setAttribute("data-core-state", "idle");
    writeReadout("STANDBY", defaultDetail, false);
    if (consoleCopy) consoleCopy.textContent = viewCopy();
  };

  const setMode = (mode: "inspect" | "explode", next: boolean): void => {
    modeState[mode] = next;
    core?.setAttribute(`data-core-${mode}`, String(next));
    for (const button of modeButtons) {
      if (button.dataset.coreMode === mode) {
        button.setAttribute("aria-pressed", String(next));
      }
    }
    if (consoleCopy) consoleCopy.textContent = viewCopy();
  };

  const modeHandlers = modeButtons.map((button) => {
    const mode = button.dataset.coreMode;
    const click = (): void => {
      if (mode !== "inspect" && mode !== "explode") return;
      setMode(mode, !modeState[mode]);
    };
    button.addEventListener("click", click);
    return { button, click };
  });

  const previewHandlers = hotspots.flatMap((hotspot) => {
    const enter = (): void => previewModule(hotspot);
    const focus = (): void => previewModule(hotspot);
    hotspot.addEventListener("pointerenter", enter);
    hotspot.addEventListener("focus", focus);
    return [
      { hotspot, type: "pointerenter" as const, handler: enter },
      { hotspot, type: "focus" as const, handler: focus },
    ];
  });

  /* Phase 04 — digital ecosystem: the scene director is the single source of
     truth for the narrative ("where am I?"), so it announces the module that owns
     the zone being entered. This listener is the single ownership point for core
     module state + camera push, keeping the hero controller free of scene logic. */
  const onCoreModule = (event: Event): void => {
    const module = (event as CustomEvent<{ module?: string | null }>).detail?.module ?? null;
    const hotspot = module
      ? (hotspots.find((item) => item.dataset.coreHotspot === module) ?? null)
      : null;
    if (module && hotspot) {
      setActive(hotspot);
      return;
    }
    resetCoreModules();
  };
  document.addEventListener("sra:core-module", onCoreModule);

  const handlers: Array<{
    hotspot: HTMLAnchorElement;
    activate: () => void;
    onKeyDown: (event: KeyboardEvent) => void;
  }> = [];

  for (const hotspot of hotspots) {
    const activate = (): void => setActive(hotspot);
    const onKeyDown = (event: KeyboardEvent): void => {
      /* Enter is handled by the browser's native anchor activation, which
         fires `click` and navigates. Space is not a native link activation,
         so translate it into a real click instead of swallowing it. */
      if (event.key !== " ") return;
      event.preventDefault();
      hotspot.click();
    };
    hotspot.addEventListener("click", activate);
    hotspot.addEventListener("keydown", onKeyDown);
    handlers.push({ hotspot, activate, onKeyDown });
  }

  return () => {
    document.removeEventListener("sra:core-module", onCoreModule);
    for (const { hotspot, activate, onKeyDown } of handlers) {
      hotspot.removeEventListener("click", activate);
      hotspot.removeEventListener("keydown", onKeyDown);
    }
    for (const { button, click } of modeHandlers) {
      button.removeEventListener("click", click);
    }
    for (const { hotspot, type, handler } of previewHandlers) {
      hotspot.removeEventListener(type, handler);
    }
  };
}
