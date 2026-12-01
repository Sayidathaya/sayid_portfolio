import { q, qa } from "./core/utils";

type Disposer = () => void;

/** SRA 3.5 — Project Anatomy mode switch. Accessible tablist, keyboard + touch. */
export function initProjectAnatomy(): Disposer | null {
  const hosts = qa<HTMLElement>("[data-anatomy]");
  if (hosts.length === 0) return null;

  const cleanups: Array<() => void> = [];

  for (const host of hosts) {
    if (host.dataset.anatomyBound === "true") continue;
    const tabs = qa<HTMLButtonElement>("[data-anatomy-tab]", host);
    const panels = qa<HTMLElement>("[data-anatomy-panel]", host);
    if (tabs.length === 0 || panels.length === 0) continue;

    host.dataset.anatomyBound = "true";

    const select = (id: string, focus = false): void => {
      for (const tab of tabs) {
        const active = tab.dataset.anatomyTab === id;
        tab.setAttribute("aria-selected", String(active));
        tab.setAttribute("aria-pressed", String(active));
        tab.tabIndex = active ? 0 : -1;
        if (active && focus) tab.focus();
      }
      for (const panel of panels) {
        panel.hidden = panel.dataset.anatomyPanel !== id;
      }
    };

    const handlers: Array<{ tab: HTMLButtonElement; click: () => void; key: (e: KeyboardEvent) => void }> = [];

    tabs.forEach((tab, index) => {
      const id = tab.dataset.anatomyTab ?? "";
      const click = (): void => select(id);
      const key = (event: KeyboardEvent): void => {
        let next = -1;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        if (next < 0) return;
        event.preventDefault();
        const nextTab = tabs[next];
        if (nextTab) select(nextTab.dataset.anatomyTab ?? id, true);
      };
      tab.addEventListener("click", click);
      tab.addEventListener("keydown", key);
      handlers.push({ tab, click, key });
    });

    cleanups.push(() => {
      for (const { tab, click, key } of handlers) {
        tab.removeEventListener("click", click);
        tab.removeEventListener("keydown", key);
      }
      delete host.dataset.anatomyBound;
    });
  }

  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
