import { q } from "./core/utils";

type Disposer = () => void;

const STUDIO_KEY = "sra35-studio";
const STUDIO_EVENT = "sra:studio-toggle";

function setStudio(on: boolean, persist = true): void {
  document.documentElement.dataset.studio = String(on);
  for (const btn of document.querySelectorAll<HTMLElement>("[data-studio-toggle]")) {
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "Exit SRA // STUDIO" : "SRA // STUDIO VIEW";
  }
  if (persist) {
    try {
      window.localStorage.setItem(STUDIO_KEY, on ? "1" : "0");
    } catch {
      /* ignore */
    }
  }
  document.dispatchEvent(new CustomEvent("sra:studio-change", { detail: { on } }));
}

export function isStudio(): boolean {
  return document.documentElement.dataset.studio === "true";
}

/** SRA 3.5 — SRA // STUDIO VIEW. Reversible, non-destructive art direction. */
export function initStudio(): Disposer | null {
  const button = q<HTMLButtonElement>("[data-studio-toggle]");

  const toggle = (): void => setStudio(!isStudio());

  const onEvent = (): void => toggle();

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.repeat || event.altKey) return;
    if (!(event.ctrlKey || event.metaKey) || !event.shiftKey) return;
    if (event.key.toLowerCase() !== "s") return;
    // Don't hijack typing in form fields / dialogs.
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true']")) return;
    event.preventDefault();
    toggle();
  };

  button?.addEventListener("click", toggle);
  document.addEventListener(STUDIO_EVENT, onEvent);
  document.addEventListener("keydown", onKeydown);

  // Restore previous local preference.
  try {
    if (window.localStorage.getItem(STUDIO_KEY) === "1") setStudio(true, false);
  } catch {
    /* ignore */
  }

  return () => {
    button?.removeEventListener("click", toggle);
    document.removeEventListener(STUDIO_EVENT, onEvent);
    document.removeEventListener("keydown", onKeydown);
    setStudio(false, false);
  };
}
