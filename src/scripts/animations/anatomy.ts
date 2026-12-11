import { gsap } from "./core/gsap";
import { isCalmMotion } from "./core/motion";
import { q, qa } from "./core/utils";

type Disposer = () => void;

/**
 * Project Anatomy mode switch plus the documented Blueprint inspector.
 * Accessible tablist, keyboard + touch, no fabricated architecture.
 */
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

    const handlers: Array<{
      tab: HTMLButtonElement;
      click: () => void;
      key: (e: KeyboardEvent) => void;
    }> = [];

    tabs.forEach((tab, index) => {
      const id = tab.dataset.anatomyTab ?? "";
      const click = (): void => select(id);
      const key = (event: KeyboardEvent): void => {
        let next = -1;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          next = (index + 1) % tabs.length;
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          next = (index - 1 + tabs.length) % tabs.length;
        } else if (event.key === "Home") {
          next = 0;
        } else if (event.key === "End") {
          next = tabs.length - 1;
        }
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

    /* ---------- Blueprint inspector -------------------------------------- */
    const blueprint = q<HTMLElement>("[data-anatomy-bp]", host);
    if (!blueprint) continue;

    const nodes = qa<HTMLButtonElement>("[data-bp-node]", blueprint);
    const columns = qa<HTMLElement>("[data-bp-col]", blueprint);
    const links = qa<HTMLElement>("[data-bp-link]", blueprint);
    const details = qa<HTMLElement>("[data-bp-detail]", blueprint);
    const empty = q<HTMLElement>("[data-bp-empty]", blueprint);
    const flow = q<HTMLElement>("[data-bp-flow]", blueprint);
    const explode = q<HTMLButtonElement>("[data-bp-explode]", blueprint);
    const reset = q<HTMLButtonElement>("[data-bp-reset]", blueprint);
    const status = q<HTMLElement>("[data-bp-status]", blueprint);
    if (nodes.length === 0) continue;

    let selectedId: string | null = null;
    let exploded = false;

    const componentCount = nodes.length;
    const labelFor = (node: HTMLButtonElement): string =>
      node.querySelector<HTMLElement>(".anatomy-bp-node-label")?.textContent?.trim() ??
      node.dataset.bpNode ??
      "Component";

    const syncReset = (): void => {
      if (reset) reset.disabled = selectedId === null && !exploded;
    };

    const setStatus = (message: string): void => {
      if (status) status.textContent = message;
    };

    const clearSelection = (): void => {
      selectedId = null;
      blueprint.removeAttribute("data-selected");
      for (const node of nodes) node.setAttribute("aria-pressed", "false");
      for (const column of columns) column.removeAttribute("data-active");
      for (const link of links) link.removeAttribute("data-active");
      for (const detail of details) detail.hidden = true;
      if (empty) empty.hidden = false;
    };

    const applyExploded = (next: boolean, announce = true): void => {
      exploded = next;
      blueprint.dataset.view = next ? "exploded" : "assembled";
      explode?.setAttribute("aria-pressed", String(next));
      if (flow && !isCalmMotion()) {
        gsap.fromTo(
          flow,
          { scale: 0.997 },
          { scale: 1, duration: 0.28, ease: "steps(3)", overwrite: "auto" },
        );
      }
      if (announce) {
        setStatus(
          `${next ? "Exploded" : "Assembled"} view${
            selectedId ? " · component keeps its documented selection" : ""
          }.`,
        );
      }
      syncReset();
    };

    const selectComponent = (node: HTMLButtonElement): void => {
      selectedId = node.dataset.bpNode ?? null;
      const columnId = node.dataset.bpCol ?? "";
      blueprint.dataset.selected = selectedId ?? "";
      if (empty) empty.hidden = true;

      for (const candidate of nodes) {
        candidate.setAttribute("aria-pressed", String(candidate === node));
      }
      for (const column of columns) {
        column.toggleAttribute("data-active", column.dataset.bpCol === columnId);
      }
      for (const link of links) {
        link.toggleAttribute(
          "data-active",
          link.dataset.bpLinkFrom === columnId || link.dataset.bpLinkTo === columnId,
        );
      }

      let activeDetail: HTMLElement | null = null;
      for (const detail of details) {
        const active = detail.dataset.bpDetail === selectedId;
        detail.hidden = !active;
        if (active) activeDetail = detail;
      }

      if (!isCalmMotion() && activeDetail) {
        gsap.fromTo(
          activeDetail,
          { autoAlpha: 0, y: 8 },
          { autoAlpha: 1, y: 0, duration: 0.26, ease: "steps(3)", overwrite: "auto" },
        );
      }

      setStatus(
        `${labelFor(node)} selected · ${node.dataset.bpCol ?? "documented"} layer · ${componentCount} documented components.`,
      );
      syncReset();
    };

    const resetBlueprint = (): void => {
      clearSelection();
      applyExploded(false, false);
      setStatus(`Assembled view · ${componentCount} documented components.`);
      syncReset();
    };

    const nodeHandlers = nodes.map((node) => {
      const click = (): void => selectComponent(node);
      node.addEventListener("click", click);
      return { node, click };
    });

    const explodeClick = (): void => {
      if (selectedId === null && !exploded) {
        clearSelection();
      }
      applyExploded(!exploded);
    };
    const resetClick = (): void => resetBlueprint();
    explode?.addEventListener("click", explodeClick);
    reset?.addEventListener("click", resetClick);

    cleanups.push(() => {
      for (const { node, click } of nodeHandlers) node.removeEventListener("click", click);
      explode?.removeEventListener("click", explodeClick);
      reset?.removeEventListener("click", resetClick);
      gsap.killTweensOf([flow, ...details].filter(Boolean));
      clearSelection();
    });
  }

  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
