import { gsap } from "./core/gsap";
import { isCalmMotion, onMotionChange } from "./core/motion";
import { qa } from "./core/utils";

type Disposer = () => void;

/**
 * Selective artifact tilt.
 *
 * Only elements explicitly marked `[data-tilt]` are tilted, and only on fine
 * pointers with motion enabled. The tilt owns `transform` on the marked
 * element; surrounding CSS deliberately leaves that property to this module.
 * Touch, calm mode and reduced-motion visitors get a static artifact.
 */
export function initArtifactTilt(): Disposer | null {
  const targets = qa<HTMLElement>("[data-tilt]");
  if (targets.length === 0) return null;

  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  let enabled = finePointer.matches && !isCalmMotion();

  const cleanups: Array<() => void> = [];

  for (const target of targets) {
    const scope = target.closest<HTMLElement>(".mv-stop-link, .mv-cartridge-screen") ?? target;
    const rotateX = gsap.quickTo(target, "rotationX", {
      duration: 0.38,
      ease: "power2.out",
      overwrite: "auto",
    });
    const rotateY = gsap.quickTo(target, "rotationY", {
      duration: 0.38,
      ease: "power2.out",
      overwrite: "auto",
    });
    const lift = gsap.quickTo(target, "y", {
      duration: 0.38,
      ease: "power2.out",
      overwrite: "auto",
    });

    const reset = (): void => {
      rotateX(0);
      rotateY(0);
      lift(0);
    };

    const enter = (event: PointerEvent): void => {
      if (!enabled || event.pointerType !== "mouse") return;
      lift(-4);
    };

    const move = (event: PointerEvent): void => {
      if (!enabled || event.pointerType !== "mouse") return;
      const rect = scope.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      rotateX(gsap.utils.clamp(-4.5, 4.5, -y * 8));
      rotateY(gsap.utils.clamp(-4.5, 4.5, x * 8));
    };

    const leave = (): void => reset();
    const focus = (): void => {
      if (enabled) lift(-4);
    };
    const blur = (): void => reset();

    scope.addEventListener("pointerenter", enter);
    scope.addEventListener("pointermove", move);
    scope.addEventListener("pointerleave", leave);
    scope.addEventListener("focusin", focus);
    scope.addEventListener("focusout", blur);

    cleanups.push(() => {
      scope.removeEventListener("pointerenter", enter);
      scope.removeEventListener("pointermove", move);
      scope.removeEventListener("pointerleave", leave);
      scope.removeEventListener("focusin", focus);
      scope.removeEventListener("focusout", blur);
      gsap.killTweensOf(target);
      gsap.set(target, { clearProps: "transform,willChange" });
    });
  }

  const onMotion = (): void => {
    enabled = finePointer.matches && !isCalmMotion();
    if (!enabled) {
      for (const target of targets) {
        gsap.killTweensOf(target);
        gsap.set(target, { rotationX: 0, rotationY: 0, y: 0 });
      }
    }
  };

  const offMotion = onMotionChange(onMotion);
  finePointer.addEventListener("change", onMotion);

  return () => {
    offMotion();
    finePointer.removeEventListener("change", onMotion);
    for (const cleanup of cleanups) cleanup();
  };
}
