/**
 * Builder / Creator profile class switch.
 *
 * The two panels are rendered from the existing skill groups and experience
 * records at build time. This module only switches state: it never introduces
 * a second content database. The active mode also drives the About palette and
 * the identity scanner tone through `data-profile-mode` on the section.
 */
type ProfileMode = "builder" | "creator";

const STORAGE_KEY = "sra:profile-mode";

const readStoredMode = (): ProfileMode | null => {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    return value === "builder" || value === "creator" ? value : null;
  } catch {
    return null;
  }
};

const writeStoredMode = (mode: ProfileMode): void => {
  try {
    sessionStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* Session storage is a convenience, never a requirement. */
  }
};

const initProfileMode = (): void => {
  const section = document.querySelector<HTMLElement>("[data-profile-mode]");
  if (!section) return;

  const buttons = Array.from(
    section.querySelectorAll<HTMLButtonElement>("[data-profile-mode-btn]"),
  );
  const panels = Array.from(section.querySelectorAll<HTMLElement>("[data-mode-panel]"));
  if (buttons.length === 0) return;

  const isMode = (value: string | undefined): value is ProfileMode =>
    value === "builder" || value === "creator";

  const apply = (mode: ProfileMode, persist: boolean): void => {
    section.dataset.profileMode = mode;
    document.documentElement.dataset.profileMode = mode;
    for (const button of buttons) {
      const active = button.dataset.profileModeBtn === mode;
      button.setAttribute("aria-pressed", String(active));
    }
    for (const panel of panels) {
      const active = panel.dataset.modePanel === mode;
      panel.setAttribute("aria-hidden", String(!active));
      if (active) panel.removeAttribute("inert");
      else panel.setAttribute("inert", "");
    }
    if (persist) writeStoredMode(mode);
  };

  const initial = readStoredMode();
  apply(initial ?? "builder", false);

  let activeMode: ProfileMode = initial ?? "builder";

  const setMode = (mode: ProfileMode, persist: boolean): void => {
    activeMode = mode;
    apply(mode, persist);
  };

  for (const button of buttons) {
    button.addEventListener("click", () => {
      if (isMode(button.dataset.profileModeBtn)) setMode(button.dataset.profileModeBtn, true);
    });
  }

  const group = section.querySelector<HTMLElement>(".profile-mode-switch");
  group?.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = buttons[(index + step + buttons.length) % buttons.length];
    if (!next) return;
    next.focus();
    if (isMode(next.dataset.profileModeBtn)) setMode(next.dataset.profileModeBtn, true);
  });

  /* Phase 03 — Builder / Creator touch swipe (scoped to the profile section).
     Swipe left advances (Builder → Creator), swipe right goes back (Creator →
     Builder). Vertical page scroll is never intercepted. */
  const touchStart = { x: 0, y: 0 };
  let tracking = false;

  const onTouchStart = (event: TouchEvent): void => {
    const touch = event.touches[0];
    if (!touch) return;
    tracking = true;
    touchStart.x = touch.clientX;
    touchStart.y = touch.clientY;
  };

  const onTouchEnd = (event: TouchEvent): void => {
    if (!tracking) return;
    tracking = false;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStart.x;
    const dy = touch.clientY - touchStart.y;
    touchStart.x = 0;
    touchStart.y = 0;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const swipeThreshold = 48;
    if (absX < swipeThreshold || absX < absY) return;
    const step = dx < 0 ? 1 : -1;
    const index = buttons.findIndex((button) => button.dataset.profileModeBtn === activeMode);
    if (index < 0) return;
    const next = buttons[(index + step + buttons.length) % buttons.length];
    if (next && isMode(next.dataset.profileModeBtn)) setMode(next.dataset.profileModeBtn, true);
  };

  section.addEventListener("touchstart", onTouchStart, { passive: true });
  section.addEventListener("touchend", onTouchEnd, { passive: true });
};

initProfileMode();
